import { GoogleGenAI } from '@google/genai';
import type { AiAnalysisResponse } from '../types/civic.ts';
import { normalizeCategory } from './civic-engine.ts';

let client: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!client) {
    client = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return client;
}

const ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    issue_type: {
      type: 'string',
      enum: [
        'pothole',
        'road_crack',
        'waterlogging',
        'drainage_blockage',
        'garbage_overflow',
        'streetlight_failure',
        'damaged_footpath',
        'public_infrastructure',
      ],
    },
    severity: {
      type: 'string',
      enum: ['low', 'medium', 'high', 'critical'],
    },
    confidence: {
      type: 'number',
      description: 'Confidence score between 0 and 1',
    },
    risk_score: {
      type: 'integer',
      description: 'Risk score from 0 to 100',
    },
    recommended_department: {
      type: 'string',
    },
    recommended_action: {
      type: 'string',
    },
    structured_description: {
      type: 'string',
    },
    explanation: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: [
    'issue_type',
    'severity',
    'confidence',
    'risk_score',
    'recommended_department',
    'recommended_action',
    'structured_description',
    'explanation',
  ],
};

export async function analyzeCivicIssueWithGemini(input: {
  description: string;
  imageBase64?: string;
  imageMimeType?: string;
  latitude?: number;
  longitude?: number;
  categoryHint?: string;
  nearbySummary?: string;
}): Promise<AiAnalysisResponse> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY_NOT_CONFIGURED');
  }

  const hasImage = Boolean(input.imageBase64 && input.imageMimeType);

  const promptText = [
    `Analyze this urban civic infrastructure report for NagarNexus AI (Lucknow Municipal Demo Context).`,
    `Citizen description: "${input.description || 'No description provided'}"`,
    input.categoryHint ? `User category hint: ${input.categoryHint}` : '',
    input.latitude != null && input.longitude != null
      ? `GPS Coordinates: ${input.latitude.toFixed(5)}, ${input.longitude.toFixed(5)}`
      : '',
    input.nearbySummary ? `Historical context near location: ${input.nearbySummary}` : '',
    hasImage
      ? 'A real photograph is attached. Visually inspect the photograph carefully before classifying the issue and severity. If the photo does not clearly show a civic defect, state that honestly and lower confidence.'
      : 'No photograph was attached (text-only report). Explicitly note in explanation that this assessment is text-only and not visually verified.',
    'Map recommended_department to one of: Road Maintenance, Drainage Department, Water Management, Sanitation Department, Electrical Department, Public Works.',
  ]
    .filter(Boolean)
    .join('\n');

  const contentBlocks = hasImage
    ? [
        {
          type: 'image' as const,
          mime_type: input.imageMimeType!,
          data: input.imageBase64!,
        },
        {
          type: 'text' as const,
          text: promptText,
        },
      ]
    : promptText;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: contentBlocks,
    system_instruction:
      'You are an expert municipal civil engineer and GIS infrastructure analyst. Return strict, objective JSON assessments. Never invent fake visual details if no image is supplied. Explain risk and priority factors clearly in plain language.',
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: ANALYSIS_SCHEMA,
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Empty response returned from Gemini analysis engine.');
  }

  const parsed = JSON.parse(rawText) as {
    issue_type: string;
    severity: string;
    confidence: number;
    risk_score: number;
    recommended_department: string;
    recommended_action: string;
    structured_description: string;
    explanation: string[];
  };

  const validSeverities = new Set(['low', 'medium', 'high', 'critical']);
  const severity = validSeverities.has(parsed.severity)
    ? (parsed.severity as AiAnalysisResponse['severity'])
    : 'medium';

  return {
    issue_type: normalizeCategory(parsed.issue_type || input.categoryHint || input.description),
    severity,
    confidence: Math.min(1, Math.max(0.1, Number(parsed.confidence) || (hasImage ? 0.8 : 0.65))),
    risk_score: Math.min(100, Math.max(10, Math.round(Number(parsed.risk_score) || 60))),
    recommended_department: parsed.recommended_department || 'Public Works',
    recommended_action: parsed.recommended_action || 'Schedule municipal field inspection.',
    structured_description: parsed.structured_description || input.description,
    explanation: Array.isArray(parsed.explanation) ? parsed.explanation.slice(0, 6) : [],
    image_verified: hasImage,
    engine_mode: hasImage ? 'gemini_multimodal' : 'gemini_text',
    model_note: hasImage
      ? 'Analyzed with server-side Gemini multimodal inspection.'
      : 'Analyzed from text description only — no image verified.',
  };
}

export async function summarizeCivicQuery(question: string, groundedDataSummary: string): Promise<string> {
  const ai = getGeminiClient();
  if (!ai) {
    return groundedDataSummary;
  }

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: `User question: "${question}"\n\nVerified database query summary (demonstration dataset):\n${groundedDataSummary}\n\nAnswer concisely in 2-3 plain-English sentences referencing only the verified numbers above. Do not fabricate metrics.`,
    system_instruction:
      'You are NagarNexus AI municipal query assistant. Summarize only the provided verified PostgreSQL query results clearly and honestly.',
    store: false,
    generation_config: { thinking_level: 'low' },
  });

  return interaction.output_text?.trim() || groundedDataSummary;
}
