import 'dotenv/config';
import express from 'express';
import {
  hashPassword,
  requireAuth,
  requireRole,
  signSessionToken,
  toSafeUser,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth';
import {
  runDetectionAgent,
  runForecastingAgent,
  runSafetyAndMatchingOrchestrator,
  runVerificationAgent,
} from './server/gemini';
import { buildSafetyAssessmentRecord, evaluateDeterministicSafety } from './server/safety';
import {
  appendAuditLog,
  computeMetrics,
  pushNotification,
  readDb,
  writeDb,
} from './server/store';
import type {
  AgentRun,
  DonationMatch,
  DonationRecord,
  MissionStatus,
  OrganizationProfile,
  RescueMission,
  StorageCondition,
  UserAccount,
} from '../../src/types';

export function createExpressBackend() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get(['/health', '/api/v1/health'], (_req, res) => {
    res.json({
      status: 'ok',
      service: 'rescueplate-ai-backend',
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/metrics', (_req, res) => {
    const db = readDb();
    res.json(computeMetrics(db));
  });

  app.post('/api/auth/register', (req, res) => {
    const {
      fullName,
      email,
      password,
      role,
      orgName,
      city,
      zone,
      address,
      phone,
      businessType,
      dailyCapacityKg,
      coldChainAvailable,
      dietaryPreferences,
      vehicleType,
      carryingCapacityKg,
      hasInsulatedBox,
    } = req.body as any;

    if (!fullName?.trim() || !email?.trim() || !password || password.length < 8) {
      res.status(400).json({
        error: 'Full name, valid email, and password (at least 8 characters) are required.',
      });
      return;
    }

    if (role !== 'donor' && role !== 'ngo' && role !== 'volunteer') {
      res.status(403).json({
        error: 'Public registration is restricted to Food Donor, NGO / Recipient, and Volunteer roles.',
      });
      return;
    }

    if (!zone?.trim() || !phone?.trim() || !address?.trim()) {
      res.status(400).json({ error: 'City zone, street address, and phone number are required.' });
      return;
    }

    const db = readDb();
    const normalizedEmail = email.trim().toLowerCase();
    if (db.users.some((u) => u.email === normalizedEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const userId = `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const orgId = `org-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const org: OrganizationProfile = {
      id: orgId,
      ownerUserId: userId,
      name: (orgName || fullName).trim(),
      role,
      city: (city || 'Lahore').trim(),
      zone: zone.trim(),
      address: address.trim(),
      contactPhone: phone.trim(),
      verificationStatus: 'pending_verification',
      ...(role === 'donor' ? { businessType: businessType || 'Restaurant' } : {}),
      ...(role === 'ngo'
        ? {
            dailyCapacityKg: Number(dailyCapacityKg) || 100,
            remainingCapacityKg: Number(dailyCapacityKg) || 100,
            coldChainAvailable: Boolean(coldChainAvailable),
            dietaryPreferences: Array.isArray(dietaryPreferences) ? dietaryPreferences : ['Halal'],
          }
        : {}),
      ...(role === 'volunteer'
        ? {
            vehicleType: vehicleType || 'motorbike',
            carryingCapacityKg: Number(carryingCapacityKg) || 25,
            hasInsulatedBox: Boolean(hasInsulatedBox),
            isAvailable: true,
            serviceAreas: [zone.trim()],
          }
        : {}),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const user: UserAccount = {
      id: userId,
      fullName: fullName.trim(),
      email: normalizedEmail,
      passwordHash: hashPassword(password),
      role,
      organizationId: orgId,
      createdAt: nowIso,
    };

    db.organizations.unshift(org);
    db.users.unshift(user);
    appendAuditLog(db, {
      actorUserId: userId,
      actorRole: role,
      action: 'PARTNER_REGISTERED',
      resourceType: 'organization',
      resourceId: orgId,
      details: `${org.name} registered as ${role} in ${org.zone}, ${org.city} (pending verification).`,
    });
    pushNotification(db, {
      roleTarget: 'admin',
      title: 'Verification Required',
      message: `${org.name} (${role.toUpperCase()}) awaits organization verification.`,
      eventType: 'ORG_PENDING_VERIFICATION',
    });
    writeDb(db);

    const token = signSessionToken(user);
    res.status(201).json({ token, user: toSafeUser(user), organization: org });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email?.trim() || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const db = readDb();
    const user = db.users.find((u) => u.email === email.trim().toLowerCase());
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const organization = user.organizationId
      ? db.organizations.find((o) => o.id === user.organizationId) ?? null
      : null;
    const token = signSessionToken(user);
    res.json({ token, user: toSafeUser(user), organization });
  });

  app.post('/api/auth/admin-login', (req, res) => {
    const { email, password, accessCode } = req.body as any;
    const configuredCode = process.env.ADMIN_ACCESS_CODE;
    if (!configuredCode) {
      res.status(503).json({
        error: 'ADMIN_ACCESS_CODE is not configured in environment secrets.',
      });
      return;
    }
    if (!accessCode || accessCode !== configuredCode) {
      res.status(403).json({ error: 'Invalid administrator authorization code.' });
      return;
    }
    if (!email?.trim() || !password || password.length < 8) {
      res.status(400).json({ error: 'Administrator email and password (8+ chars) are required.' });
      return;
    }
    const db = readDb();
    const normalizedEmail = email.trim().toLowerCase();
    let adminUser = db.users.find((u) => u.email === normalizedEmail && u.role === 'admin');

    if (!adminUser) {
      if (db.users.some((u) => u.email === normalizedEmail)) {
        res.status(409).json({ error: 'Email is already registered under a non-admin role.' });
        return;
      }
      adminUser = {
        id: `adm-${Date.now()}`,
        fullName: 'RescuePlate Administrator',
        email: normalizedEmail,
        passwordHash: hashPassword(password),
        role: 'admin',
        createdAt: new Date().toISOString(),
      };
      db.users.unshift(adminUser);
      appendAuditLog(db, {
        actorUserId: adminUser.id,
        actorRole: 'admin',
        action: 'ADMIN_PROVISIONED',
        resourceType: 'user',
        resourceId: adminUser.id,
        details: `Authorized administrator provisioned for ${normalizedEmail}.`,
      });
      writeDb(db);
    } else if (!verifyPassword(password, adminUser.passwordHash)) {
      res.status(401).json({ error: 'Invalid administrator password.' });
      return;
    }

    const token = signSessionToken(adminUser);
    res.json({ token, user: toSafeUser(adminUser), organization: null });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const user = req.authUser!;
    const organization = user.organizationId
      ? db.organizations.find((o) => o.id === user.organizationId) ?? null
      : null;
    res.json({ user, organization });
  });

  return app;
}
