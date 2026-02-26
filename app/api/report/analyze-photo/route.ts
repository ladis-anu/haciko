import { NextResponse } from 'next/server';
import { z } from 'zod';

import { buildReportEmbedding } from '@/lib/report-matching/embedding';
import { fuseBreedCandidates, inferDominantAnimalType, loadBreedAliasIndex } from '@/lib/report-matching/breed-alias';
import type { BreedCandidateDetailed } from '@/lib/report-matching/breed-alias';
import { inferHfBreedPredictions } from '@/lib/report-matching/hf-client';
import { buildPhotoFingerprintFromBuffer } from '@/lib/report-matching/photo-fingerprint';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const MAX_UPLOAD_SIZE = 8 * 1024 * 1024;
const FALLBACK_GEMINI_IMAGE_MODEL = 'gemini-2.5-flash';
const AI_MATCHING_V2_ENABLED = process.env.AI_MATCHING_V2_ENABLED !== 'false';

const GEMINI_MODEL_ALIASES: Record<string, string> = {
  'gemini-3.0-flash': 'gemini-3-flash-preview',
  'gemini-3.1-pro': 'gemini-3.1-pro-preview',
};

const geminiInferenceSchema = z.object({
  animalType: z.enum(['dog', 'cat', 'bird', 'other']).nullable().optional(),
  breedCandidates: z.array(z.string().trim().min(1)).max(5).default([]),
  colorHints: z.array(z.string().trim().min(1)).max(5).default([]),
  confidence: z.number().min(0).max(1).optional(),
  description: z.string().trim().max(300).optional(),
  gender: z.enum(['male', 'female', 'unknown']).nullable().optional(),
  size: z.enum(['tiny', 'small', 'medium', 'large']).nullable().optional(),
});

type GeminiInference = z.infer<typeof geminiInferenceSchema>;
type AnimalType = 'dog' | 'cat' | 'bird' | 'other';

function normalizeColorHints(input: string[]): string[] {
  return [...new Set(input.map((value) => value.trim().toLowerCase()).filter((value) => value.length > 0))].slice(0, 5);
}

function normalizeBreedCandidates(input: string[]): string[] {
  return [...new Set(input.map((value) => value.trim()).filter((value) => value.length > 0))].slice(0, 5);
}

function resolveGeminiImageModel(configuredModel: string | undefined): string {
  const requestedModel = configuredModel?.trim();
  if (!requestedModel) {
    return FALLBACK_GEMINI_IMAGE_MODEL;
  }

  return GEMINI_MODEL_ALIASES[requestedModel] ?? requestedModel;
}

function clampConfidence(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  if (value > 1 && value <= 100) {
    return Number((value / 100).toFixed(2));
  }

  return Math.max(0, Math.min(1, Number(value.toFixed(4))));
}

function recoverInferencePayload(raw: unknown): GeminiInference | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  const value = raw as Record<string, unknown>;

  const animalType =
    value.animalType === 'dog' ||
    value.animalType === 'cat' ||
    value.animalType === 'bird' ||
    value.animalType === 'other'
      ? value.animalType
      : null;
  const gender =
    value.gender === 'male' || value.gender === 'female' || value.gender === 'unknown' ? value.gender : null;
  const size =
    value.size === 'tiny' || value.size === 'small' || value.size === 'medium' || value.size === 'large'
      ? value.size
      : null;

  const breedCandidates = Array.isArray(value.breedCandidates)
    ? normalizeBreedCandidates(value.breedCandidates.filter((item): item is string => typeof item === 'string'))
    : [];
  const colorHints = Array.isArray(value.colorHints)
    ? normalizeColorHints(value.colorHints.filter((item): item is string => typeof item === 'string'))
    : [];

  const rawConfidence =
    typeof value.confidence === 'number'
      ? value.confidence
      : typeof value.confidence === 'string'
        ? Number(value.confidence)
        : 0;

  const description = typeof value.description === 'string' ? value.description.trim().slice(0, 300) : undefined;

  return {
    animalType,
    breedCandidates,
    colorHints,
    confidence: clampConfidence(rawConfidence),
    description,
    gender,
    size,
  };
}

function extractJsonPayload(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return trimmed;
  }

  const codeBlockMatch = /```(?:json)?\s*([\s\S]+?)\s*```/i.exec(trimmed);
  if (codeBlockMatch?.[1]) {
    return codeBlockMatch[1].trim();
  }

  const firstBracket = trimmed.indexOf('{');
  const lastBracket = trimmed.lastIndexOf('}');
  if (firstBracket >= 0 && lastBracket > firstBracket) {
    return trimmed.slice(firstBracket, lastBracket + 1);
  }

  throw new Error('Model response did not contain JSON payload.');
}

async function callGeminiForPhotoAnalysis(base64Image: string, mimeType: string): Promise<GeminiInference> {
  const geminiApiKey = process.env.GEMINI_API_KEY;
  if (!geminiApiKey) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

  const model = resolveGeminiImageModel(process.env.GEMINI_IMAGE_MODEL);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiApiKey}`;

  const prompt = `You are classifying one pet photo for a lost/found pet app.
Return ONLY compact JSON with this exact shape:
{
  "animalType": "dog" | "cat" | "bird" | "other" | null,
  "breedCandidates": string[],
  "gender": "male" | "female" | "unknown" | null,
  "size": "tiny" | "small" | "medium" | "large" | null,
  "colorHints": string[],
  "description": string,
  "confidence": number
}
Rules:
- confidence must be in range 0..1.
- breedCandidates max 5, sorted by likelihood.
- colorHints max 5, lowercase simple words.
- If unsure, use null/unknown and lower confidence.`;

  const response = await fetch(endpoint, {
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inline_data: {
                data: base64Image,
                mime_type: mimeType,
              },
            },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    }),
    headers: {
      'content-type': 'application/json',
    },
    method: 'POST',
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Gemini request failed (${response.status}): ${errorBody}`);
  }

  const body = (await response.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };

  const text = body.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? '';
  if (!text) {
    throw new Error('Gemini returned empty response.');
  }

  const jsonPayload = extractJsonPayload(text);
  const parsedJson = JSON.parse(jsonPayload) as unknown;

  const parsed = geminiInferenceSchema.safeParse(parsedJson);
  if (parsed.success) {
    return {
      ...parsed.data,
      breedCandidates: normalizeBreedCandidates(parsed.data.breedCandidates ?? []),
      colorHints: normalizeColorHints(parsed.data.colorHints ?? []),
      confidence: clampConfidence(parsed.data.confidence ?? 0),
    };
  }

  const recovered = recoverInferencePayload(parsedJson);
  if (recovered) {
    console.warn('Gemini response required recovery fallback.', parsed.error.message);
    return recovered;
  }

  throw new Error(`Gemini response schema mismatch: ${parsed.error.message}`);
}

function normalizeDetailedCandidates(candidates: BreedCandidateDetailed[]): BreedCandidateDetailed[] {
  return candidates
    .map((candidate) => ({
      animalType: candidate.animalType,
      breedId: candidate.breedId,
      confidence: clampConfidence(candidate.confidence),
      name: candidate.name.trim(),
      source: candidate.source,
    }))
    .filter((candidate) => candidate.name.length > 0)
    .slice(0, 8);
}

function selectFusedAnimalType(args: {
  geminiAnimalType: AnimalType | null;
  geminiConfidence: number;
  hfAnimalType: AnimalType | null;
  hfTypeConfidence: number | null;
  dominantBreedAnimalType: AnimalType | null;
}): { animalType: AnimalType | null; typeConfidence: number } {
  if (AI_MATCHING_V2_ENABLED && args.hfAnimalType && (args.hfTypeConfidence ?? 0) >= 0.7) {
    return {
      animalType: args.hfAnimalType,
      typeConfidence: clampConfidence(args.hfTypeConfidence ?? 0),
    };
  }

  if (args.geminiAnimalType) {
    return {
      animalType: args.geminiAnimalType,
      typeConfidence: clampConfidence(args.geminiConfidence),
    };
  }

  if (args.dominantBreedAnimalType) {
    return {
      animalType: args.dominantBreedAnimalType,
      typeConfidence: clampConfidence(args.hfTypeConfidence ?? 0.55),
    };
  }

  return {
    animalType: null,
    typeConfidence: clampConfidence(args.geminiConfidence),
  };
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('photo');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Missing photo file.' }, { status: 400 });
    }

    if (file.size <= 0 || file.size > MAX_UPLOAD_SIZE) {
      return NextResponse.json({ error: 'Photo size is invalid.' }, { status: 400 });
    }

    const mimeType = file.type || 'image/jpeg';
    if (!mimeType.startsWith('image/')) {
      return NextResponse.json({ error: 'Unsupported file type.' }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const imageBuffer = Buffer.from(arrayBuffer);
    const base64Image = imageBuffer.toString('base64');

    const inference = await callGeminiForPhotoAnalysis(base64Image, mimeType);
    const admin = createSupabaseAdminClient();

    const [breedIndex, hfInference, photoFingerprint] = await Promise.all([
      loadBreedAliasIndex(admin).catch((error) => {
        console.error('Failed to load breed aliases for analysis:', error);
        return {
          byBreedId: new Map(),
          byNormalizedAlias: new Map(),
        };
      }),
      AI_MATCHING_V2_ENABLED
        ? inferHfBreedPredictions(imageBuffer, mimeType).catch((error) => {
            console.error('Hugging Face breed inference failed:', error);
            return null;
          })
        : Promise.resolve(null),
      AI_MATCHING_V2_ENABLED ? buildPhotoFingerprintFromBuffer(imageBuffer) : Promise.resolve(null),
    ]);

    const fusedDetailedCandidates = normalizeDetailedCandidates(
      fuseBreedCandidates({
        geminiCandidates: inference.breedCandidates,
        geminiConfidence: inference.confidence ?? 0,
        hfPredictions: hfInference?.predictions ?? [],
        index: breedIndex,
      }),
    );

    const dominantBreedAnimalType = inferDominantAnimalType(fusedDetailedCandidates) as AnimalType | null;
    const hfAnimalType = hfInference?.predictions[0] ? dominantBreedAnimalType : null;

    const { animalType: fusedAnimalType, typeConfidence } = selectFusedAnimalType({
      dominantBreedAnimalType,
      geminiAnimalType: inference.animalType ?? null,
      geminiConfidence: inference.confidence ?? 0,
      hfAnimalType,
      hfTypeConfidence: hfInference?.predictions[0]?.score ?? null,
    });

    const breedCandidatesDetailed =
      fusedDetailedCandidates.length > 0
        ? fusedDetailedCandidates
        : normalizeDetailedCandidates(
            inference.breedCandidates.map((candidate, index) => ({
              animalType: null,
              breedId: null,
              confidence: clampConfidence(Math.max(0.4, (inference.confidence ?? 0.6) - index * 0.1)),
              name: candidate,
              source: 'gemini' as const,
            })),
          );

    const breedCandidates = normalizeBreedCandidates(breedCandidatesDetailed.map((candidate) => candidate.name));

    const breedConfidence = clampConfidence(breedCandidatesDetailed[0]?.confidence ?? 0);
    const geminiConfidence = clampConfidence(inference.confidence ?? 0);
    const fusedConfidence = clampConfidence((typeConfidence + Math.max(breedConfidence, geminiConfidence)) / 2);

    const queryEmbedding = buildReportEmbedding({
      animalType: fusedAnimalType,
      breedCandidates,
      colorHints: inference.colorHints,
      description: inference.description ?? null,
      gender: inference.gender ?? null,
      size: inference.size ?? null,
    });

    const resolvedGeminiModel = resolveGeminiImageModel(process.env.GEMINI_IMAGE_MODEL);

    return NextResponse.json({
      inferred: {
        animalType: fusedAnimalType,
        breedCandidates,
        breedCandidatesDetailed,
        breedConfidence,
        colorHints: inference.colorHints,
        confidence: fusedConfidence,
        description: inference.description ?? '',
        gender: inference.gender ?? 'unknown',
        size: inference.size ?? null,
        sourceConfidences: {
          gemini: geminiConfidence,
          hf: hfInference?.predictions[0]?.score != null ? clampConfidence(hfInference.predictions[0].score) : null,
        },
        typeConfidence,
      },
      modelVersions: {
        breedClassifier: hfInference?.model ?? null,
        gemini: resolvedGeminiModel,
      },
      photoFingerprint,
      queryEmbedding,
    });
  } catch (error) {
    console.error('Error analyzing report photo:', error);
    const details = error instanceof Error ? error.message.slice(0, 300) : null;
    return NextResponse.json({ details, error: 'Failed to analyze photo.' }, { status: 500 });
  }
}
