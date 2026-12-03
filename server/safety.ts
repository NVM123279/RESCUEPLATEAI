import type { DonationRecord, SafetyAssessment, SafetyStatus } from '../src/types';

export interface DeterministicSafetyResult {
  status: SafetyStatus;
  riskLevel: 'low' | 'moderate' | 'high';
  deterministicFlags: string[];
  missingFields: string[];
}

export function evaluateDeterministicSafety(
  donation: Pick<
    DonationRecord,
    | 'title'
    | 'category'
    | 'totalQuantityKg'
    | 'preparedAt'
    | 'expiresAt'
    | 'storageCondition'
    | 'temperatureCelsius'
    | 'packagingType'
    | 'pickupAddress'
    | 'allergens'
  >
): DeterministicSafetyResult {
  const missingFields: string[] = [];
  const deterministicFlags: string[] = [];

  if (!donation.title?.trim()) missingFields.push('Food name');
  if (!donation.category?.trim()) missingFields.push('Food category');
  if (!donation.totalQuantityKg || donation.totalQuantityKg <= 0) missingFields.push('Quantity (kg)');
  if (!donation.preparedAt) missingFields.push('Preparation date and time');
  if (!donation.expiresAt) missingFields.push('Best-before or expiry time');
  if (!donation.packagingType?.trim()) missingFields.push('Packaging type');
  if (!donation.pickupAddress?.trim()) missingFields.push('Collection address');

  if (missingFields.length > 0) {
    return {
      status: 'INFORMATION_REQUIRED',
      riskLevel: 'high',
      deterministicFlags: ['Required safety or traceability fields are incomplete.'],
      missingFields,
    };
  }

  const now = Date.now();
  const prepMs = new Date(donation.preparedAt).getTime();
  const expMs = new Date(donation.expiresAt).getTime();

  if (Number.isNaN(prepMs) || Number.isNaN(expMs)) {
    return {
      status: 'INFORMATION_REQUIRED',
      riskLevel: 'high',
      deterministicFlags: ['Preparation or expiry timestamp format is invalid.'],
      missingFields: ['Valid preparation & expiry timestamps'],
    };
  }

  if (expMs <= now) {
    return {
      status: 'EXPIRED',
      riskLevel: 'high',
      deterministicFlags: ['Best-before / expiry window has already elapsed.'],
      missingFields: [],
    };
  }

  const hoursSincePrep = (now - prepMs) / 3_600_000;
  const cat = donation.category.toLowerCase();
  const isCookedOrDairy =
    cat.includes('cooked') ||
    cat.includes('hot') ||
    cat.includes('dairy') ||
    cat.includes('meat');

  if (isCookedOrDairy && donation.storageCondition === 'ambient_sealed') {
    if (hoursSincePrep > 4) {
      deterministicFlags.push(
        `Perishable ${donation.category} held at ambient temperature for ${hoursSincePrep.toFixed(1)}h (> 4h limit).`
      );
      return {
        status: 'REJECTED',
        riskLevel: 'high',
        deterministicFlags,
        missingFields: [],
      };
    }
    deterministicFlags.push(
      `Perishable ${donation.category} held at ambient temperature (${hoursSincePrep.toFixed(1)}h). Requires human safety review.`
    );
    return {
      status: 'REQUIRES_HUMAN_REVIEW',
      riskLevel: 'moderate',
      deterministicFlags,
      missingFields: [],
    };
  }

  if (
    donation.storageCondition === 'hot_held' &&
    typeof donation.temperatureCelsius === 'number' &&
    donation.temperatureCelsius < 60
  ) {
    deterministicFlags.push(
      `Hot-held food recorded below 60°C (${donation.temperatureCelsius}°C). Requires Food Safety Officer review.`
    );
    return {
      status: 'REQUIRES_HUMAN_REVIEW',
      riskLevel: 'high',
      deterministicFlags,
      missingFields: [],
    };
  }

  if (
    donation.storageCondition === 'refrigerated' &&
    typeof donation.temperatureCelsius === 'number' &&
    donation.temperatureCelsius > 8
  ) {
    deterministicFlags.push(
      `Refrigerated food temperature above 8°C (${donation.temperatureCelsius}°C). Requires Food Safety Officer review.`
    );
    return {
      status: 'REQUIRES_HUMAN_REVIEW',
      riskLevel: 'moderate',
      deterministicFlags,
      missingFields: [],
    };
  }

  if (isCookedOrDairy && typeof donation.temperatureCelsius !== 'number') {
    deterministicFlags.push(
      'Temperature reading not supplied for perishable batch; routed to Food Safety Officer review.'
    );
    return {
      status: 'REQUIRES_HUMAN_REVIEW',
      riskLevel: 'moderate',
      deterministicFlags,
      missingFields: [],
    };
  }

  if (hoursSincePrep > 4 && donation.storageCondition === 'hot_held') {
    deterministicFlags.push(
      `Hot-held cooked food exceeded 4-hour holding window (${hoursSincePrep.toFixed(1)}h).`
    );
    return {
      status: 'REQUIRES_HUMAN_REVIEW',
      riskLevel: 'moderate',
      deterministicFlags,
      missingFields: [],
    };
  }

  // Deterministic rules passed; human review or explicit eligibility applies
  deterministicFlags.push('Passed deterministic time, expiry, and storage temperature checks.');
  return {
    status: 'ELIGIBLE',
    riskLevel: 'low',
    deterministicFlags,
    missingFields: [],
  };
}

export function buildSafetyAssessmentRecord(
  donationId: string,
  det: DeterministicSafetyResult,
  aiSummary?: string
): SafetyAssessment {
  return {
    id: `saf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    donationId,
    status: det.status,
    riskLevel: det.riskLevel,
    deterministicFlags: det.deterministicFlags,
    missingFields: det.missingFields,
    aiSummary,
    assessedAt: new Date().toISOString(),
  };
}
