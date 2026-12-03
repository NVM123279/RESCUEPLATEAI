import type {
  AgentRun,
  AppNotification,
  AuditLogEntry,
  DonationMatch,
  DonationRecord,
  MissionStatus,
  MissionTimelineEvent,
  NgoFoodRequest,
  OrganizationProfile,
  PartnerInquiry,
  PlatformMetrics,
  RescueMission,
  SafeUser,
  SafetyAssessment,
  UserRole,
  ZoneForecast,
} from './types';

const TOKEN_STORAGE_KEY = 'rescueplate_auth_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function getAiBaseUrl(): string {
  const envUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;
  return envUrl ? envUrl.replace(/\/$/, '') : '';
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const aiBase = getAiBaseUrl();
  const targetUrl = aiBase && url.startsWith('/api/') ? `${aiBase}${url}` : url;

  const res = await fetch(targetUrl, {
    ...init,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string; detail?: string }).error || (data as { detail?: string }).detail || `Request failed (${res.status})`);
  }
  return data as T;
}

export function fetchMetrics(): Promise<PlatformMetrics> {
  return requestJson<PlatformMetrics>('/api/metrics');
}

export function submitInquiry(payload: {
  name: string;
  email: string;
  phone: string;
  organizationName: string;
  inquiryType: 'donor_partnership' | 'ngo_partnership' | 'volunteer' | 'general';
  city: string;
  message: string;
}): Promise<PartnerInquiry> {
  return requestJson<PartnerInquiry>('/api/inquiries', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface AuthSessionResponse {
  token: string;
  user: SafeUser;
  organization: OrganizationProfile | null;
}

export function registerPartner(payload: {
  fullName: string;
  email: string;
  password: string;
  role: 'donor' | 'ngo' | 'volunteer';
  orgName: string;
  city: string;
  zone: string;
  address: string;
  phone: string;
  businessType?: string;
  dailyCapacityKg?: number;
  coldChainAvailable?: boolean;
  dietaryPreferences?: string[];
  vehicleType?: 'motorbike' | 'car' | 'van' | 'bicycle';
  carryingCapacityKg?: number;
  hasInsulatedBox?: boolean;
}): Promise<AuthSessionResponse> {
  return requestJson<AuthSessionResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthSessionResponse> {
  return requestJson<AuthSessionResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginAdmin(payload: {
  email: string;
  password: string;
  accessCode: string;
}): Promise<AuthSessionResponse> {
  return requestJson<AuthSessionResponse>('/api/auth/admin-login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function requestPasswordReset(email: string): Promise<{ accepted: boolean; message: string }> {
  return requestJson('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function fetchCurrentSession(): Promise<{
  user: SafeUser;
  organization: OrganizationProfile | null;
}> {
  return requestJson('/api/auth/me');
}

export function updateMyOrganization(
  payload: Partial<OrganizationProfile>
): Promise<OrganizationProfile> {
  return requestJson<OrganizationProfile>('/api/organizations/me', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function fetchDonations(): Promise<DonationRecord[]> {
  return requestJson<DonationRecord[]>('/api/donations');
}

export function createDonation(payload: Partial<DonationRecord>): Promise<DonationRecord> {
  return requestJson<DonationRecord>('/api/donations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function classifyFoodWithAi(payload: {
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
}> {
  return requestJson(`${getAiBaseUrl()}/api/v1/ai/classify-food`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function analyzeDonationWithAi(donationId: string): Promise<{
  donation: DonationRecord;
  assessment: SafetyAssessment;
  matches: DonationMatch[];
  orchestratorSummary: string;
  run: AgentRun;
}> {
  return requestJson(`${getAiBaseUrl()}/api/v1/ai/analyze-donation`, {
    method: 'POST',
    body: JSON.stringify({ donationId }),
  });
}

export function fetchMatches(): Promise<DonationMatch[]> {
  return requestJson<DonationMatch[]>('/api/matches');
}

export function claimDonation(
  donationId: string,
  requestedKg: number
): Promise<{ match: DonationMatch; mission: RescueMission }> {
  return requestJson(`/api/donations/${encodeURIComponent(donationId)}/claim`, {
    method: 'POST',
    body: JSON.stringify({ requestedKg }),
  });
}

export function respondToMatch(
  matchId: string,
  decision: 'accept' | 'reject'
): Promise<{ match: DonationMatch; mission?: RescueMission }> {
  return requestJson(`/api/matches/${encodeURIComponent(matchId)}/respond`, {
    method: 'POST',
    body: JSON.stringify({ decision }),
  });
}

export function fetchNgoRequests(): Promise<NgoFoodRequest[]> {
  return requestJson<NgoFoodRequest[]>('/api/ngo/requests');
}

export function createNgoRequest(payload: {
  foodCategory: string;
  requiredKg: number;
  beneficiaryCount: number;
  urgency: 'normal' | 'high' | 'urgent';
  dietaryRestrictions: string;
  pickupPreference: 'volunteer_delivery' | 'ngo_pickup';
}): Promise<NgoFoodRequest> {
  return requestJson<NgoFoodRequest>('/api/ngo/requests', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchMissions(): Promise<RescueMission[]> {
  return requestJson<RescueMission[]>('/api/missions');
}

export function fetchMissionEvents(missionId: string): Promise<MissionTimelineEvent[]> {
  return requestJson<MissionTimelineEvent[]>(
    `/api/missions/${encodeURIComponent(missionId)}/events`
  );
}

export function claimMission(missionId: string): Promise<RescueMission> {
  return requestJson<RescueMission>(`/api/missions/${encodeURIComponent(missionId)}/claim`, {
    method: 'POST',
  });
}

export function verifyMissionPickup(
  missionId: string,
  pickupToken: string,
  collectedKg?: number
): Promise<RescueMission> {
  return requestJson<RescueMission>(
    `/api/missions/${encodeURIComponent(missionId)}/verify-pickup`,
    {
      method: 'POST',
      body: JSON.stringify({ pickupToken, collectedKg }),
    }
  );
}

export function deliverMission(
  missionId: string,
  payload: {
    deliveredKg: number;
    evidenceNotes: string;
    discrepancyNotes?: string;
    deliveryPhotoDataUrl?: string;
  }
): Promise<RescueMission> {
  return requestJson<RescueMission>(`/api/missions/${encodeURIComponent(missionId)}/deliver`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function verifyDeliveryWithAi(missionId: string): Promise<{
  mission: RescueMission;
  audit: { verified: boolean; discrepancyDetected: boolean; verificationSummary: string };
}> {
  return requestJson(`${getAiBaseUrl()}/api/v1/ai/verify-delivery`, {
    method: 'POST',
    body: JSON.stringify({ missionId }),
  });
}

export function transitionMission(
  missionId: string,
  status: Extract<MissionStatus, 'CANCELLED' | 'FAILED'>,
  reason: string
): Promise<RescueMission> {
  return requestJson<RescueMission>(
    `/api/missions/${encodeURIComponent(missionId)}/transition`,
    {
      method: 'POST',
      body: JSON.stringify({ status, reason }),
    }
  );
}

export interface AdminOverviewResponse {
  metrics: PlatformMetrics;
  users: SafeUser[];
  organizations: OrganizationProfile[];
  donations: DonationRecord[];
  safetyAssessments: SafetyAssessment[];
  missions: RescueMission[];
  agentRuns: AgentRun[];
  forecasts: ZoneForecast[];
  inquiries: PartnerInquiry[];
  auditLogs: AuditLogEntry[];
}

export function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  return requestJson<AdminOverviewResponse>('/api/admin/overview');
}

export function verifyOrganization(
  orgId: string,
  status: 'verified' | 'rejected'
): Promise<OrganizationProfile> {
  return requestJson<OrganizationProfile>(
    `/api/admin/organizations/${encodeURIComponent(orgId)}/verify`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }
  );
}

export function reviewDonationSafety(
  donationId: string,
  status: 'ELIGIBLE' | 'REJECTED',
  reviewerNotes: string
): Promise<DonationRecord> {
  return requestJson<DonationRecord>(
    `/api/admin/donations/${encodeURIComponent(donationId)}/safety`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status, reviewerNotes }),
    }
  );
}

export function runForecastDemand(): Promise<{
  sufficientData: boolean;
  summary: string;
  forecasts: ZoneForecast[];
  latencyMs: number;
}> {
  return requestJson(`${getAiBaseUrl()}/api/v1/ai/forecast-demand`, {
    method: 'POST',
  });
}

export function fetchNotifications(): Promise<AppNotification[]> {
  return requestJson<AppNotification[]>('/api/notifications');
}

export function markNotificationRead(id: string): Promise<{ ok: boolean }> {
  return requestJson(`/api/notifications/${encodeURIComponent(id)}/read`, {
    method: 'PATCH',
  });
}
