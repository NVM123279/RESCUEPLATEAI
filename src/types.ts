export type UserRole = 'donor' | 'ngo' | 'volunteer' | 'admin';

export type VerificationStatus = 'pending_verification' | 'verified' | 'rejected';

export type SafetyStatus =
  | 'INFORMATION_REQUIRED'
  | 'PENDING_REVIEW'
  | 'ELIGIBLE'
  | 'REJECTED'
  | 'EXPIRED'
  | 'REQUIRES_HUMAN_REVIEW';

export type MissionStatus =
  | 'CREATED'
  | 'AWAITING_RECIPIENT'
  | 'AWAITING_APPROVAL'
  | 'ACCEPTED'
  | 'PICKUP_PENDING'
  | 'PICKUP_ASSIGNED'
  | 'COLLECTED'
  | 'DELIVERED'
  | 'VERIFIED'
  | 'FAILED'
  | 'CANCELLED';

export type StorageCondition = 'hot_held' | 'refrigerated' | 'ambient_sealed' | 'frozen';

export interface UserAccount {
  id: string;
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  organizationId?: string;
  createdAt: string;
}

export interface SafeUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  organizationId?: string;
  createdAt: string;
}

export interface OrganizationProfile {
  id: string;
  ownerUserId: string;
  name: string;
  role: 'donor' | 'ngo' | 'volunteer';
  city: string;
  zone: string;
  address: string;
  contactPhone: string;
  verificationStatus: VerificationStatus;
  verifiedAt?: string;
  verifiedBy?: string;
  // Donor
  businessType?: string;
  // NGO
  dailyCapacityKg?: number;
  remainingCapacityKg?: number;
  coldChainAvailable?: boolean;
  dietaryPreferences?: string[];
  // Volunteer
  vehicleType?: 'motorbike' | 'car' | 'van' | 'bicycle';
  carryingCapacityKg?: number;
  hasInsulatedBox?: boolean;
  isAvailable?: boolean;
  serviceAreas?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface FoodItemEntry {
  name: string;
  category: string;
  quantityKg: number;
  unit: string;
  allergens: string[];
  ingredients?: string;
}

export interface SafetyAssessment {
  id: string;
  donationId: string;
  status: SafetyStatus;
  riskLevel: 'low' | 'moderate' | 'high';
  deterministicFlags: string[];
  missingFields: string[];
  aiSummary?: string;
  reviewerId?: string;
  reviewerNotes?: string;
  assessedAt: string;
}

export interface DonationMatch {
  id: string;
  donationId: string;
  ngoId: string;
  ngoName: string;
  ngoZone: string;
  allocatedKg: number;
  matchScore: number;
  rationale: string;
  status: 'recommended' | 'accepted' | 'rejected' | 'expired';
  respondedAt?: string;
}

export interface DonationRecord {
  id: string;
  code: string;
  donorOrgId: string;
  donorOrgName: string;
  createdByUserId: string;
  title: string;
  category: string;
  description: string;
  items: FoodItemEntry[];
  totalQuantityKg: number;
  allocatedQuantityKg: number;
  unit: string;
  preparedAt: string;
  expiresAt: string;
  storageCondition: StorageCondition;
  temperatureCelsius?: number;
  packagingType: string;
  allergens: string[];
  pickupWindowStart: string;
  pickupWindowEnd: string;
  pickupZone: string;
  pickupAddress: string;
  notes?: string;
  photoDataUrl?: string;
  isDraft: boolean;
  safetyStatus: SafetyStatus;
  safetyAssessmentId?: string;
  aiSuggestions?: {
    standardizedCategory: string;
    missingInformation: string[];
    allergenWarnings: string[];
    confirmedByDonor: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

export interface MissionTimelineEvent {
  id: string;
  missionId: string;
  status: MissionStatus;
  actorName: string;
  actorRole: UserRole | 'system';
  note: string;
  createdAt: string;
}

export interface RescueMission {
  id: string;
  code: string;
  donationId: string;
  matchId: string;
  donorOrgId: string;
  donorOrgName: string;
  ngoOrgId: string;
  ngoOrgName: string;
  volunteerUserId?: string;
  volunteerOrgId?: string;
  volunteerName?: string;
  foodTitle: string;
  allocatedKg: number;
  collectedKg?: number;
  deliveredKg?: number;
  discrepancyNotes?: string;
  pickupZone: string;
  pickupAddress: string;
  deliveryZone: string;
  deliveryAddress: string;
  pickupWindow: string;
  transportRequirement: string;
  status: MissionStatus;
  pickupToken: string;
  pickupTokenUsed: boolean;
  pickupVerifiedAt?: string;
  deliveryVerifiedAt?: string;
  deliveryEvidenceNotes?: string;
  deliveryPhotoDataUrl?: string;
  verificationSummary?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NgoFoodRequest {
  id: string;
  ngoOrgId: string;
  ngoOrgName: string;
  zone: string;
  foodCategory: string;
  requiredKg: number;
  beneficiaryCount: number;
  urgency: 'normal' | 'high' | 'urgent';
  dietaryRestrictions: string;
  pickupPreference: 'volunteer_delivery' | 'ngo_pickup';
  status: 'open' | 'fulfilled' | 'closed';
  createdAt: string;
}

export type AgentName =
  | 'Detection Agent'
  | 'Forecasting Agent'
  | 'Matching Agent'
  | 'Safety Agent'
  | 'Logistics Agent'
  | 'Verification Agent'
  | 'Orchestrator Agent';

export interface AgentRun {
  id: string;
  agent: AgentName;
  donationId?: string;
  missionId?: string;
  trigger: string;
  inputSummary: string;
  outputSummary: string;
  toolCalls: string[];
  status: 'completed' | 'awaiting_human_approval' | 'failed';
  retryCount: number;
  errorDetails?: string;
  humanApproved?: boolean;
  latencyMs: number;
  tokenUsage?: number;
  model: string;
  startedAt: string;
  endedAt: string;
}

export interface AppNotification {
  id: string;
  userId?: string;
  orgId?: string;
  roleTarget?: UserRole;
  title: string;
  message: string;
  eventType: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorUserId: string;
  actorRole: UserRole | 'system';
  action: string;
  resourceType: string;
  resourceId: string;
  details: string;
  createdAt: string;
}

export interface PartnerInquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  organizationName: string;
  inquiryType: 'donor_partnership' | 'ngo_partnership' | 'volunteer' | 'general';
  city: string;
  message: string;
  createdAt: string;
}

export interface ZoneForecast {
  zone: string;
  estimatedSurplusKg: number;
  estimatedDemandKg: number;
  confidenceNote: string;
  recommendation: string;
}

export interface PlatformMetrics {
  reportedKg: number;
  acceptedKg: number;
  collectedKg: number;
  deliveredKg: number;
  verifiedKg: number;
  completedDeliveries: number;
  verifiedMissions: number;
  failedOrCancelledMissions: number;
  activeDonors: number;
  verifiedNgos: number;
  activeVolunteers: number;
  pendingVerifications: number;
  pendingSafetyReviews: number;
  activeMissionsCount: number;
  citiesServed: number;
}
