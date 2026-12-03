import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  DonationRecord,
  OrganizationProfile,
  RescueMission,
  ZoneForecast,
} from '../src/types';
import type { DeterministicSafetyResult } from './safety';

const MODEL_NAME = 'gemini-4-hydrogen';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add a Gemini API key in Settings > Secrets to execute AI agents.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function runDetectionAgent(input: {
  title: string;
  description: string;
  category: string;
  packagingType: string;
  photoDataUrl?: string;
}): Promise<{
  standardizedCategory: string;
  missingInformation: string[];
  allergenWarnings: string[];
  summary: string;
  latencyMs: number;
  tokenUsage?: number;
}> {
  const ai = getClient();
  const startedAt = Date.now();

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (input.photoDataUrl && input.photoDataUrl.startsWith('data:')) {
    const match = input.photoDataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      parts.push({
        inlineData: {
          mimeType: match[1],
          data: match[2],
        },
      });
    }
  }

  parts.push({
    text: `You are the Detection Agent for RescuePlate AI in Lahore, Pakistan.
Analyze this food donation submission.
STRICT RULE: Do NOT invent factual attributes such as exact weights, preparation times, ingredients not mentioned/visible, or declare food safe. Only classify the food category, highlight potential common allergens to confirm with the donor, and list any missing details that should be verified.

Submission:
- Food Name: ${input.title}
- Category Selected: ${input.category}
- Description: ${input.description}
- Packaging: ${input.packagingType}`,
  });

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: { parts },
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          standardizedCategory: { type: Type.STRING },
          missingInformation: { type: Type.ARRAY, items: { type: Type.STRING } },
          allergenWarnings: { type: Type.ARRAY, items: { type: Type.STRING } },
          summary: { type: Type.STRING },
        },
        required: ['standardizedCategory', 'missingInformation', 'allergenWarnings', 'summary'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    standardizedCategory: string;
    missingInformation: string[];
    allergenWarnings: string[];
    summary: string;
  };

  return {
    standardizedCategory: parsed.standardizedCategory || input.category,
    missingInformation: Array.isArray(parsed.missingInformation) ? parsed.missingInformation : [],
    allergenWarnings: Array.isArray(parsed.allergenWarnings) ? parsed.allergenWarnings : [],
    summary: parsed.summary || 'Classified submission.',
    latencyMs: Date.now() - startedAt,
    tokenUsage: response.usageMetadata?.totalTokenCount,
  };
}

export async function runSafetyAndMatchingOrchestrator(
  donation: DonationRecord,
  deterministic: DeterministicSafetyResult,
  verifiedNgos: OrganizationProfile[]
): Promise<{
  safetyReviewNote: string;
  recommendations: Array<{
    ngoId: string;
    ngoName: string;
    ngoZone: string;
    allocatedKg: number;
    matchScore: number;
    rationale: string;
  }>;
  orchestratorSummary: string;
  latencyMs: number;
  tokenUsage?: number;
}> {
  const ai = getClient();
  const startedAt = Date.now();

  const eligibleNgos = verifiedNgos.filter(
    (n) =>
      n.role === 'ngo' &&
      n.verificationStatus === 'verified' &&
      (n.remainingCapacityKg ?? 0) > 0
  );

  const ngoListText =
    eligibleNgos.length > 0
      ? eligibleNgos
          .map(
            (n) =>
              `id=${n.id} | name=${n.name} | zone=${n.zone} | remainingCapacityKg=${n.remainingCapacityKg ?? 0} | coldChain=${Boolean(n.coldChainAvailable)} | dietary=${(n.dietaryPreferences ?? []).join(', ') || 'General'}`
          )
          .join('\n')
      : 'NO_VERIFIED_NGOS_WITH_CAPACITY';

  const availableKg = Math.max(0, donation.totalQuantityKg - donation.allocatedQuantityKg);

  const prompt = `You are the RescuePlate AI Orchestrator coordinating Safety Agent and Matching Agent.
STRICT RULES:
1. You CANNOT override deterministic safety status (${deterministic.status}) or certify unsafe food.
2. You MUST NEVER invent NGOs. Only recommend NGOs from the EXACT verified database list below. If the list says NO_VERIFIED_NGOS_WITH_CAPACITY, return an empty recommendations array [].
3. Never allocate more than availableKg (${availableKg} kg) or exceed an NGO's remainingCapacityKg.
4. For refrigerated/frozen food, only match NGOs with coldChain=true.

DONATION:
- Code: ${donation.code}
- Food: ${donation.title} (${donation.category})
- Available Quantity: ${availableKg} kg
- Storage: ${donation.storageCondition} (${donation.temperatureCelsius ?? 'not recorded'}°C)
- Pickup Zone: ${donation.pickupZone}
- Deterministic Safety Status: ${deterministic.status}
- Deterministic Flags: ${deterministic.deterministicFlags.join(' | ')}

VERIFIED NGOs IN DATABASE:
${ngoListText}`;

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          safetyReviewNote: { type: Type.STRING },
          orchestratorSummary: { type: Type.STRING },
          recommendations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                ngoId: { type: Type.STRING },
                ngoName: { type: Type.STRING },
                ngoZone: { type: Type.STRING },
                allocatedKg: { type: Type.NUMBER },
                matchScore: { type: Type.INTEGER },
                rationale: { type: Type.STRING },
              },
              required: ['ngoId', 'ngoName', 'ngoZone', 'allocatedKg', 'matchScore', 'rationale'],
            },
          },
        },
        required: ['safetyReviewNote', 'orchestratorSummary', 'recommendations'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    safetyReviewNote: string;
    orchestratorSummary: string;
    recommendations: Array<{
      ngoId: string;
      ngoName: string;
      ngoZone: string;
      allocatedKg: number;
      matchScore: number;
      rationale: string;
    }>;
  };

  // Enforce deterministic guardrail: filter out any NGO not actually in verified DB
  const validNgoIds = new Set(eligibleNgos.map((n) => n.id));
  let remainingToAllocate = availableKg;
  const safeRecommendations = (parsed.recommendations ?? [])
    .filter((rec) => validNgoIds.has(rec.ngoId))
    .map((rec) => {
      const ngo = eligibleNgos.find((n) => n.id === rec.ngoId)!;
      const cap = ngo.remainingCapacityKg ?? 0;
      const alloc = Math.min(Math.max(1, Number(rec.allocatedKg) || availableKg), cap, remainingToAllocate);
      remainingToAllocate = Math.max(0, remainingToAllocate - alloc);
      return {
        ngoId: ngo.id,
        ngoName: ngo.name,
        ngoZone: ngo.zone,
        allocatedKg: Number(alloc.toFixed(1)),
        matchScore: Math.min(100, Math.max(1, Math.round(rec.matchScore))),
        rationale: rec.rationale,
      };
    })
    .filter((rec) => rec.allocatedKg > 0);

  return {
    safetyReviewNote: parsed.safetyReviewNote || deterministic.deterministicFlags.join(' '),
    recommendations: deterministic.status === 'ELIGIBLE' ? safeRecommendations : [],
    orchestratorSummary:
      parsed.orchestratorSummary ||
      `Processed ${donation.code} under ${deterministic.status} safety state.`,
    latencyMs: Date.now() - startedAt,
    tokenUsage: response.usageMetadata?.totalTokenCount,
  };
}

export async function runForecastingAgent(
  donations: DonationRecord[],
  missions: RescueMission[]
): Promise<{
  sufficientData: boolean;
  summary: string;
  forecasts: ZoneForecast[];
  latencyMs: number;
  tokenUsage?: number;
}> {
  const ai = getClient();
  const startedAt = Date.now();

  if (donations.length < 2) {
    return {
      sufficientData: false,
      summary:
        'Insufficient historical donation data. At least 2 recorded donations are required before generating zone supply/demand estimates.',
      forecasts: [],
      latencyMs: Date.now() - startedAt,
    };
  }

  const donationLines = donations
    .map((d) => `${d.code}: ${d.totalQuantityKg}kg ${d.category} in ${d.pickupZone} (${d.safetyStatus})`)
    .join('\n');
  const missionLines = missions
    .map((m) => `${m.code}: ${m.allocatedKg}kg ${m.pickupZone} -> ${m.deliveryZone} (${m.status})`)
    .join('\n');

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `You are the Forecasting Agent for RescuePlate AI.
Analyze ONLY the real recorded database entries below and produce realistic zone-level estimates. Clearly label predictions as estimates grounded in the observed records.

RECORDED DONATIONS:
${donationLines}

RECORDED MISSIONS:
${missionLines || 'None yet'}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          forecasts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                zone: { type: Type.STRING },
                estimatedSurplusKg: { type: Type.NUMBER },
                estimatedDemandKg: { type: Type.NUMBER },
                confidenceNote: { type: Type.STRING },
                recommendation: { type: Type.STRING },
              },
              required: [
                'zone',
                'estimatedSurplusKg',
                'estimatedDemandKg',
                'confidenceNote',
                'recommendation',
              ],
            },
          },
        },
        required: ['summary', 'forecasts'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    summary: string;
    forecasts: ZoneForecast[];
  };

  return {
    sufficientData: true,
    summary: parsed.summary || 'Forecast estimates updated from recorded database activity.',
    forecasts: Array.isArray(parsed.forecasts) ? parsed.forecasts : [],
    latencyMs: Date.now() - startedAt,
    tokenUsage: response.usageMetadata?.totalTokenCount,
  };
}

export async function runVerificationAgent(
  mission: RescueMission,
  deliveredKg: number,
  evidenceNotes: string
): Promise<{
  verified: boolean;
  discrepancyDetected: boolean;
  verificationSummary: string;
  latencyMs: number;
  tokenUsage?: number;
}> {
  const ai = getClient();
  const startedAt = Date.now();

  if (!mission.pickupTokenUsed || !mission.pickupVerifiedAt) {
    throw new Error(
      'Cannot verify delivery before pickup token confirmation has been recorded.'
    );
  }

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `You are the Verification Agent for RescuePlate AI.
Audit this real delivery record. Flag any discrepancy if deliveredKg differs significantly from allocatedKg or if evidence notes indicate damage/spoilage.

Mission: ${mission.code} (${mission.foodTitle})
Allocated: ${mission.allocatedKg} kg
Collected: ${mission.collectedKg ?? mission.allocatedKg} kg
Delivered & Confirmed by Recipient: ${deliveredKg} kg
Pickup Verified At: ${mission.pickupVerifiedAt}
Recipient Evidence Notes: ${evidenceNotes}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          verified: { type: Type.BOOLEAN },
          discrepancyDetected: { type: Type.BOOLEAN },
          verificationSummary: { type: Type.STRING },
        },
        required: ['verified', 'discrepancyDetected', 'verificationSummary'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    verified: boolean;
    discrepancyDetected: boolean;
    verificationSummary: string;
  };

  return {
    verified: Boolean(parsed.verified),
    discrepancyDetected: Boolean(parsed.discrepancyDetected),
    verificationSummary:
      parsed.verificationSummary ||
      `Verified ${deliveredKg} kg delivered for ${mission.code}.`,
    latencyMs: Date.now() - startedAt,
    tokenUsage: response.usageMetadata?.totalTokenCount,
  };
}
