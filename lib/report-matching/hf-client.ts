import { getOptionalEnv } from '@/lib/env';

export interface HfBreedPrediction {
  label: string;
  score: number;
}

export interface HfBreedInferenceResult {
  model: string;
  predictions: HfBreedPrediction[];
  provider: 'huggingface';
}

interface HfPredictionPayload {
  label?: unknown;
  score?: unknown;
}

function toPrediction(input: unknown): HfBreedPrediction | null {
  if (!input || typeof input !== 'object') {
    return null;
  }

  const value = input as HfPredictionPayload;
  const label = typeof value.label === 'string' ? value.label.trim() : '';
  if (!label) {
    return null;
  }

  const rawScore = typeof value.score === 'number' ? value.score : Number(value.score);
  if (!Number.isFinite(rawScore)) {
    return null;
  }

  const score = Math.max(0, Math.min(1, rawScore));
  return {
    label,
    score,
  };
}

function normalizePredictions(payload: unknown): HfBreedPrediction[] {
  if (!Array.isArray(payload)) {
    return [];
  }

  const out: HfBreedPrediction[] = [];

  for (const item of payload) {
    if (Array.isArray(item)) {
      for (const nestedItem of item) {
        const parsed = toPrediction(nestedItem);
        if (parsed) {
          out.push(parsed);
        }
      }
      continue;
    }

    const parsed = toPrediction(item);
    if (parsed) {
      out.push(parsed);
    }
  }

  out.sort((left, right) => right.score - left.score);
  return out.slice(0, 12);
}

function resolveHfModelName(): string {
  const configured = getOptionalEnv('HF_BREED_CLASSIFIER_MODEL');
  if (configured) {
    return configured;
  }

  // Fallback to a generic image classifier if project-specific model isn't configured yet.
  return 'microsoft/resnet-50';
}

export async function inferHfBreedPredictions(
  imageBuffer: Buffer,
  mimeType: string,
): Promise<HfBreedInferenceResult | null> {
  const apiKey = getOptionalEnv('HF_API_KEY');
  if (!apiKey) {
    return null;
  }

  const model = resolveHfModelName();
  const endpoint = `https://api-inference.huggingface.co/models/${encodeURIComponent(model)}`;

  const response = await fetch(endpoint, {
    body: new Uint8Array(imageBuffer),
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': mimeType || 'application/octet-stream',
    },
    method: 'POST',
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Hugging Face request failed (${response.status}): ${body.slice(0, 300)}`);
  }

  const payload = (await response.json()) as unknown;

  // HF may return an object like { error: "Model ... is currently loading" }.
  if (payload && typeof payload === 'object' && 'error' in payload) {
    const message = String((payload as { error?: unknown }).error ?? '').trim();
    if (message) {
      throw new Error(`Hugging Face inference error: ${message}`);
    }
  }

  const predictions = normalizePredictions(payload);
  if (predictions.length === 0) {
    return null;
  }

  return {
    model,
    predictions,
    provider: 'huggingface',
  };
}
