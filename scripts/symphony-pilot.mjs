#!/usr/bin/env node

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { parse as parseYaml } from 'yaml';

const DEFAULT_WORKFLOW_PATH = path.resolve(process.cwd(), 'WORKFLOW.md');
const DEFAULT_LINEAR_ENDPOINT = 'https://api.linear.app/graphql';
const DEFAULT_POLL_INTERVAL_MS = 30_000;
const DEFAULT_HOOK_TIMEOUT_MS = 60_000;
const DEFAULT_TURN_TIMEOUT_MS = 60 * 60 * 1000;

async function main() {
  const cli = parseArgs(process.argv.slice(2));

  if (cli.help) {
    printHelp();
    return;
  }

  const workflowPath = path.resolve(
    process.cwd(),
    cli.workflowPath ?? process.env.SYMPHONY_WORKFLOW_PATH ?? DEFAULT_WORKFLOW_PATH,
  );
  const workflow = await loadWorkflow(workflowPath);
  const config = buildConfig(workflow, workflowPath);

  if (cli.watch) {
    console.log(`[symphony-pilot] watching ${workflowPath} every ${config.pollIntervalMs}ms`);
    while (true) {
      await runTick({ cli, workflow, config });
      await sleep(config.pollIntervalMs);
    }
  }

  await runTick({ cli, workflow, config });
}

async function runTick({ cli, workflow, config }) {
  const issues = await fetchCandidateIssues(config);
  const filteredIssues = selectIssues(issues, cli.issueIdentifier, cli.maxIssues);

  if (filteredIssues.length === 0) {
    console.log('[symphony-pilot] no eligible issues found');
    return;
  }

  for (const issue of filteredIssues) {
    await runIssue({ cli, workflow, config, issue });
  }
}

async function runIssue({ cli, workflow, config, issue }) {
  const workspaceKey = sanitizeWorkspaceKey(issue.identifier);
  const workspacePath = path.join(config.workspaceRoot, workspaceKey);
  const symphonyDir = path.join(workspacePath, '.symphony');
  const createdNow = await ensureDir(workspacePath);
  await ensureDir(symphonyDir);

  const baseEnv = createIssueEnv({ issue, workspaceKey, workspacePath, config });

  if (createdNow && config.hooks.afterCreate) {
    await runHook('after_create', config.hooks.afterCreate, workspacePath, baseEnv, config.hooks.timeoutMs);
  }

  const prompt = renderTemplate(workflow.promptTemplate, {
    issue,
    attempt: 0,
  });

  const issueFile = path.join(symphonyDir, 'issue.json');
  const promptFile = path.join(symphonyDir, 'prompt.md');
  const runFile = path.join(symphonyDir, 'last-run.json');
  const logFile = path.join(symphonyDir, `run-${Date.now()}.log`);

  await fs.writeFile(issueFile, `${JSON.stringify(issue, null, 2)}\n`, 'utf8');
  await fs.writeFile(promptFile, `${prompt}\n`, 'utf8');

  const runEnv = {
    ...baseEnv,
    SYMPHONY_ISSUE_JSON: issueFile,
    SYMPHONY_PROMPT_FILE: promptFile,
    SYMPHONY_LOG_FILE: logFile,
  };

  const summary = {
    issue: issue.identifier,
    title: issue.title,
    state: issue.state,
    workspacePath,
    promptFile,
    command: config.codexCommand,
    dryRun: cli.dryRun,
  };

  if (cli.dryRun) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  if (!config.codexCommand) {
    throw new Error('Missing codex.command in WORKFLOW.md; use --dry-run to test discovery without agent execution.');
  }

  if (config.hooks.beforeRun) {
    await runHook('before_run', config.hooks.beforeRun, workspacePath, runEnv, config.hooks.timeoutMs);
  }

  const startedAt = new Date().toISOString();
  console.log(`[symphony-pilot] starting ${issue.identifier} in ${workspacePath}`);

  let status = 'success';
  let exitCode = 0;
  let errorMessage = null;

  try {
    const result = await runShell(config.codexCommand, workspacePath, runEnv, config.turnTimeoutMs, logFile);
    exitCode = result.exitCode;
    if (result.exitCode !== 0) {
      status = 'failed';
      errorMessage = `Agent command exited with code ${result.exitCode}`;
      throw new Error(errorMessage);
    }
  } catch (error) {
    status = 'failed';
    errorMessage = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    const finishedAt = new Date().toISOString();
    await fs.writeFile(
      runFile,
      `${JSON.stringify(
        {
          issue: issue.identifier,
          title: issue.title,
          startedAt,
          finishedAt,
          status,
          exitCode,
          error: errorMessage,
          workspacePath,
          promptFile,
          logFile,
        },
        null,
        2,
      )}\n`,
      'utf8',
    );

    if (config.hooks.afterRun) {
      try {
        await runHook('after_run', config.hooks.afterRun, workspacePath, runEnv, config.hooks.timeoutMs);
      } catch (hookError) {
        console.error(`[symphony-pilot] after_run hook failed for ${issue.identifier}: ${formatError(hookError)}`);
      }
    }
  }

  console.log(`[symphony-pilot] finished ${issue.identifier}`);
}

async function loadWorkflow(workflowPath) {
  const raw = await fs.readFile(workflowPath, 'utf8');

  if (!raw.startsWith('---\n')) {
    return {
      config: {},
      promptTemplate: raw.trim(),
    };
  }

  const endMarker = raw.indexOf('\n---\n', 4);
  if (endMarker === -1) {
    throw new Error(`Invalid front matter in ${workflowPath}: missing closing ---`);
  }

  const frontMatter = raw.slice(4, endMarker);
  const body = raw.slice(endMarker + 5).trim();
  const parsed = parseYaml(frontMatter);

  if (parsed !== null && typeof parsed !== 'object') {
    throw new Error(`Front matter in ${workflowPath} must decode to an object`);
  }

  return {
    config: parsed ?? {},
    promptTemplate: body,
  };
}

function buildConfig(workflow, workflowPath) {
  const tracker = workflow.config.tracker ?? {};
  const polling = workflow.config.polling ?? {};
  const workspace = workflow.config.workspace ?? {};
  const hooks = workflow.config.hooks ?? {};
  const agent = workflow.config.agent ?? {};
  const codex = workflow.config.codex ?? {};

  const trackerKind = String(tracker.kind ?? '').trim();
  if (trackerKind !== 'linear') {
    throw new Error(`Unsupported tracker.kind in ${workflowPath}: ${trackerKind || '<missing>'}`);
  }

  const apiKey = resolveMaybeEnv(tracker.api_key) ?? process.env.LINEAR_API_KEY ?? '';
  const projectSlug = resolveMaybeEnv(tracker.project_slug) ?? '';
  const activeStates = normalizeStringList(tracker.active_states, ['Todo', 'In Progress']);

  if (!apiKey) {
    throw new Error('Missing Linear API key. Set tracker.api_key or LINEAR_API_KEY.');
  }
  if (!projectSlug) {
    throw new Error('Missing Linear project slug. Set tracker.project_slug.');
  }

  return {
    linearEndpoint: String(tracker.endpoint ?? DEFAULT_LINEAR_ENDPOINT).trim() || DEFAULT_LINEAR_ENDPOINT,
    apiKey,
    projectSlug,
    activeStates,
    pollIntervalMs: parsePositiveInt(polling.interval_ms, DEFAULT_POLL_INTERVAL_MS),
    workspaceRoot: resolvePathLike(workspace.root) ?? path.join(os.tmpdir(), 'symphony_workspaces'),
    hooks: {
      afterCreate: normalizeMultiline(hooks.after_create),
      beforeRun: normalizeMultiline(hooks.before_run),
      afterRun: normalizeMultiline(hooks.after_run),
      timeoutMs: parsePositiveInt(hooks.timeout_ms, DEFAULT_HOOK_TIMEOUT_MS),
    },
    maxConcurrentAgents: parsePositiveInt(agent.max_concurrent_agents, 1),
    codexCommand: normalizeMultiline(codex.command),
    turnTimeoutMs: parsePositiveInt(codex.turn_timeout_ms, DEFAULT_TURN_TIMEOUT_MS),
  };
}

async function fetchCandidateIssues(config) {
  const query = `
    query CandidateIssues($projectSlug: String!, $states: [String!]) {
      issues(
        first: 50
        filter: {
          project: { slugId: { eq: $projectSlug } }
          state: { name: { in: $states } }
        }
        orderBy: updatedAt
      ) {
        nodes {
          id
          identifier
          title
          description
          priority
          url
          branchName
          createdAt
          updatedAt
          state {
            name
          }
          labels {
            nodes {
              name
            }
          }
        }
      }
    }
  `;

  const response = await fetch(config.linearEndpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: config.apiKey,
    },
    body: JSON.stringify({
      query,
      variables: {
        projectSlug: config.projectSlug,
        states: config.activeStates,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Linear request failed with ${response.status} ${response.statusText}`);
  }

  const payload = await response.json();
  if (payload.errors?.length) {
    throw new Error(`Linear GraphQL error: ${payload.errors.map((error) => error.message).join('; ')}`);
  }

  const nodes = payload.data?.issues?.nodes;
  if (!Array.isArray(nodes)) {
    throw new Error('Linear response did not include issues.nodes');
  }

  return nodes
    .map((issue) => ({
      id: String(issue.id),
      identifier: String(issue.identifier),
      title: String(issue.title ?? ''),
      description: typeof issue.description === 'string' ? issue.description : '',
      priority: typeof issue.priority === 'number' ? issue.priority : null,
      state: String(issue.state?.name ?? ''),
      branch_name: typeof issue.branchName === 'string' ? issue.branchName : null,
      url: typeof issue.url === 'string' ? issue.url : null,
      labels: Array.isArray(issue.labels?.nodes)
        ? issue.labels.nodes
            .map((label) =>
              String(label.name ?? '')
                .trim()
                .toLowerCase(),
            )
            .filter(Boolean)
        : [],
      created_at: typeof issue.createdAt === 'string' ? issue.createdAt : null,
      updated_at: typeof issue.updatedAt === 'string' ? issue.updatedAt : null,
    }))
    .toSorted(compareIssues);
}

function compareIssues(left, right) {
  const leftPriority = left.priority ?? Number.MAX_SAFE_INTEGER;
  const rightPriority = right.priority ?? Number.MAX_SAFE_INTEGER;
  if (leftPriority !== rightPriority) {
    return leftPriority - rightPriority;
  }
  const leftUpdated = Date.parse(left.updated_at ?? '') || 0;
  const rightUpdated = Date.parse(right.updated_at ?? '') || 0;
  return leftUpdated - rightUpdated;
}

function selectIssues(issues, issueIdentifier, maxIssues) {
  const filtered = issueIdentifier
    ? issues.filter((issue) => issue.identifier.toLowerCase() === issueIdentifier.toLowerCase())
    : issues;

  return filtered.slice(0, maxIssues);
}

function createIssueEnv({ issue, workspaceKey, workspacePath, config }) {
  return {
    SYMPHONY_WORKSPACE_KEY: workspaceKey,
    SYMPHONY_WORKSPACE_PATH: workspacePath,
    SYMPHONY_ISSUE_ID: issue.id,
    SYMPHONY_ISSUE_IDENTIFIER: issue.identifier,
    SYMPHONY_ISSUE_TITLE: issue.title,
    SYMPHONY_ISSUE_STATE: issue.state,
    SYMPHONY_ISSUE_URL: issue.url ?? '',
    SYMPHONY_LINEAR_PROJECT_SLUG: config.projectSlug,
  };
}

function renderTemplate(template, scope) {
  const source =
    template.trim().length > 0
      ? template
      : 'You are working on Linear issue {{ issue.identifier }}: {{ issue.title }}.';

  return source.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_match, expression) => {
    const pathParts = String(expression)
      .split('.')
      .map((part) => part.trim())
      .filter(Boolean);

    if (pathParts.length === 0) {
      throw new Error('Empty template expression');
    }

    let value = scope;
    for (const part of pathParts) {
      if (value && typeof value === 'object' && part in value) {
        value = value[part];
      } else {
        throw new Error(`Unknown template variable: ${expression}`);
      }
    }

    if (value === null || typeof value === 'undefined') {
      return '';
    }

    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      return String(value);
    }

    throw new Error(`Template variable must resolve to a primitive value: ${expression}`);
  });
}

async function runHook(name, command, cwd, env, timeoutMs) {
  console.log(`[symphony-pilot] hook ${name} -> ${cwd}`);
  await runShell(command, cwd, env, timeoutMs);
}

async function runShell(command, cwd, extraEnv, timeoutMs, logFile = null) {
  const { spawn } = await import('node:child_process');

  await ensureDir(cwd);

  return new Promise((resolve, reject) => {
    const child = spawn('bash', ['-lc', command], {
      cwd,
      env: {
        ...process.env,
        ...extraEnv,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const appendLog = async (chunk) => {
      if (!logFile) {
        return;
      }
      await fs.appendFile(logFile, chunk, 'utf8');
    };

    const onData = (streamName) => async (chunk) => {
      const text = chunk.toString();
      if (streamName === 'stdout') {
        stdout += text;
      } else {
        stderr += text;
      }
      process.stdout.write(text);
      try {
        await appendLog(text);
      } catch (error) {
        console.error(`[symphony-pilot] failed to append log: ${formatError(error)}`);
      }
    };

    child.stdout.on('data', (chunk) => {
      void onData('stdout')(chunk);
    });
    child.stderr.on('data', (chunk) => {
      void onData('stderr')(chunk);
    });

    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            if (settled) {
              return;
            }
            settled = true;
            child.kill('SIGTERM');
            reject(new Error(`Command timed out after ${timeoutMs}ms`));
          }, timeoutMs)
        : null;

    child.on('error', (error) => {
      if (settled) {
        return;
      }
      settled = true;
      if (timer) {
        clearTimeout(timer);
      }
      reject(error);
    });

    child.on('close', (exitCode) => {
      if (settled) {
        return;
      }
      settled = true;
      if (timer) {
        clearTimeout(timer);
      }
      resolve({ exitCode: exitCode ?? 1, stdout, stderr });
    });
  });
}

async function ensureDir(targetPath) {
  try {
    await fs.access(targetPath);
    return false;
  } catch {
    await fs.mkdir(targetPath, { recursive: true });
    return true;
  }
}

function sanitizeWorkspaceKey(identifier) {
  return identifier.replace(/[^A-Za-z0-9._-]/g, '_');
}

function normalizeStringList(value, fallback) {
  if (Array.isArray(value)) {
    const list = value.map((item) => String(item).trim()).filter(Boolean);
    return list.length > 0 ? list : fallback;
  }

  if (typeof value === 'string') {
    const list = value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    return list.length > 0 ? list : fallback;
  }

  return fallback;
}

function normalizeMultiline(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function resolveMaybeEnv(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.startsWith('$') && trimmed.length > 1) {
    return process.env[trimmed.slice(1)]?.trim() ?? null;
  }

  return trimmed;
}

function resolvePathLike(value) {
  const resolved = resolveMaybeEnv(value);
  if (!resolved) {
    return null;
  }

  if (resolved.startsWith('~/')) {
    return path.join(os.homedir(), resolved.slice(2));
  }

  return path.resolve(process.cwd(), resolved);
}

function parseArgs(args) {
  const cli = {
    dryRun: false,
    help: false,
    issueIdentifier: null,
    maxIssues: 1,
    watch: false,
    workflowPath: null,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    switch (arg) {
      case '--dry-run':
        cli.dryRun = true;
        break;
      case '--help':
      case '-h':
        cli.help = true;
        break;
      case '--issue':
        cli.issueIdentifier = args[index + 1] ?? null;
        index += 1;
        break;
      case '--max-issues':
        cli.maxIssues = Math.max(1, Number.parseInt(args[index + 1] ?? '1', 10) || 1);
        index += 1;
        break;
      case '--watch':
        cli.watch = true;
        break;
      case '--workflow':
        cli.workflowPath = args[index + 1] ?? null;
        index += 1;
        break;
      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return cli;
}

function printHelp() {
  console.log(`
Usage: node scripts/symphony-pilot.mjs [options]

Options:
  --dry-run           Discover Linear issues, render prompt, and print what would run
  --issue ABC-123     Restrict execution to a single issue identifier
  --max-issues N      Run up to N issues in sequence (default: 1)
  --watch             Poll continuously using polling.interval_ms from WORKFLOW.md
  --workflow PATH     Use a custom WORKFLOW.md path
  --help, -h          Show this help
`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatError(error) {
  return error instanceof Error ? error.message : String(error);
}

main().catch((error) => {
  console.error(`[symphony-pilot] ${formatError(error)}`);
  process.exitCode = 1;
});
