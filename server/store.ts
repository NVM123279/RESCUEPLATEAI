import fs from 'fs';
import path from 'path';
import type {
  AgentRun,
  AppNotification,
  AuditLogEntry,
  DonationMatch,
  DonationRecord,
  MissionTimelineEvent,
  NgoFoodRequest,
  OrganizationProfile,
  PartnerInquiry,
  PlatformMetrics,
  RescueMission,
  SafetyAssessment,
  UserAccount,
  ZoneForecast,
} from '../src/types';

export interface RescuePlateDatabase {
  users: UserAccount[];
  organizations: OrganizationProfile[];
  donations: DonationRecord[];
  safetyAssessments: SafetyAssessment[];
  matches: DonationMatch[];
  missions: RescueMission[];
  missionEvents: MissionTimelineEvent[];
  ngoRequests: NgoFoodRequest[];
  agentRuns: AgentRun[];
  notifications: AppNotification[];
  auditLogs: AuditLogEntry[];
  inquiries: PartnerInquiry[];
  forecasts: ZoneForecast[];
}

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'rescueplate.json');

function createEmptyDatabase(): RescuePlateDatabase {
  return {
    users: [],
    organizations: [],
    donations: [],
    safetyAssessments: [],
    matches: [],
    missions: [],
    missionEvents: [],
    ngoRequests: [],
    agentRuns: [],
    notifications: [],
    auditLogs: [],
    inquiries: [],
    forecasts: [],
  };
}

export function readDb(): RescuePlateDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const empty = createEmptyDatabase();
    fs.writeFileSync(DATA_FILE, JSON.stringify(empty, null, 2), 'utf-8');
    return empty;
  }
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<RescuePlateDatabase>;
    return {
      ...createEmptyDatabase(),
      ...parsed,
    };
  } catch {
    const empty = createEmptyDatabase();
    fs.writeFileSync(DATA_FILE, JSON.stringify(empty, null, 2), 'utf-8');
    return empty;
  }
}

export function writeDb(db: RescuePlateDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf-8');
}

export function appendAuditLog(
  db: RescuePlateDatabase,
  entry: Omit<AuditLogEntry, 'id' | 'createdAt'>
): void {
  db.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    ...entry,
  });
}

export function pushNotification(
  db: RescuePlateDatabase,
  notification: Omit<AppNotification, 'id' | 'read' | 'createdAt'>
): void {
  db.notifications.unshift({
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    read: false,
    createdAt: new Date().toISOString(),
    ...notification,
  });
}

export function computeMetrics(db: RescuePlateDatabase): PlatformMetrics {
  const nonDraftDonations = db.donations.filter((d) => !d.isDraft);
  const reportedKg = nonDraftDonations.reduce((s, d) => s + d.totalQuantityKg, 0);

  const acceptedMissions = db.missions.filter(
    (m) => m.status !== 'CANCELLED' && m.status !== 'FAILED'
  );
  const acceptedKg = acceptedMissions.reduce((s, m) => s + m.allocatedKg, 0);

  const collectedKg = db.missions.reduce((s, m) => s + (m.collectedKg ?? 0), 0);
  const deliveredMissions = db.missions.filter(
    (m) => m.status === 'DELIVERED' || m.status === 'VERIFIED'
  );
  const deliveredKg = deliveredMissions.reduce((s, m) => s + (m.deliveredKg ?? 0), 0);

  const verifiedMissionsList = db.missions.filter((m) => m.status === 'VERIFIED');
  const verifiedKg = verifiedMissionsList.reduce((s, m) => s + (m.deliveredKg ?? 0), 0);

  const failedOrCancelledMissions = db.missions.filter(
    (m) => m.status === 'FAILED' || m.status === 'CANCELLED'
  ).length;

  const activeDonors = db.organizations.filter(
    (o) => o.role === 'donor' && o.verificationStatus === 'verified'
  ).length;
  const verifiedNgos = db.organizations.filter(
    (o) => o.role === 'ngo' && o.verificationStatus === 'verified'
  ).length;
  const activeVolunteers = db.organizations.filter(
    (o) => o.role === 'volunteer' && o.verificationStatus === 'verified'
  ).length;

  const pendingVerifications = db.organizations.filter(
    (o) => o.verificationStatus === 'pending_verification'
  ).length;

  const pendingSafetyReviews = nonDraftDonations.filter(
    (d) =>
      d.safetyStatus === 'REQUIRES_HUMAN_REVIEW' ||
      d.safetyStatus === 'PENDING_REVIEW'
  ).length;

  const activeMissionsCount = db.missions.filter(
    (m) => m.status !== 'VERIFIED' && m.status !== 'FAILED' && m.status !== 'CANCELLED'
  ).length;

  const cities = new Set(
    db.organizations
      .filter((o) => o.verificationStatus === 'verified')
      .map((o) => o.city.trim().toLowerCase())
      .filter(Boolean)
  );

  return {
    reportedKg: Number(reportedKg.toFixed(1)),
    acceptedKg: Number(acceptedKg.toFixed(1)),
    collectedKg: Number(collectedKg.toFixed(1)),
    deliveredKg: Number(deliveredKg.toFixed(1)),
    verifiedKg: Number(verifiedKg.toFixed(1)),
    completedDeliveries: deliveredMissions.length,
    verifiedMissions: verifiedMissionsList.length,
    failedOrCancelledMissions,
    activeDonors,
    verifiedNgos,
    activeVolunteers,
    pendingVerifications,
    pendingSafetyReviews,
    activeMissionsCount,
    citiesServed: cities.size,
  };
}
