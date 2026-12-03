import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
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
} from './src/types';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // CORS for split-origin deployment (Frontend on Vercel -> Backend on Railway)
  const configuredOrigins = (process.env.FRONTEND_ORIGIN || '')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);

  app.use((req, res, next) => {
    const requestOrigin = req.headers.origin?.replace(/\/$/, '');
    if (configuredOrigins.length === 0 || configuredOrigins.includes('*')) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin || '*');
    } else if (requestOrigin && configuredOrigins.includes(requestOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    }
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Credentials', 'true');

    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.use(express.json({ limit: '12mb' }));

  // ── Health & Public Metrics ──────────────────────────────────────────────────
  app.get(['/health', '/api/v1/health'], (_req, res) => {
    res.json({
      status: 'ok',
      service: 'rescueplate-ai',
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

  app.post('/api/inquiries', (req, res) => {
    const { name, email, phone, organizationName, inquiryType, city, message } = req.body as {
      name?: string;
      email?: string;
      phone?: string;
      organizationName?: string;
      inquiryType?: 'donor_partnership' | 'ngo_partnership' | 'volunteer' | 'general';
      city?: string;
      message?: string;
    };

    if (!name?.trim() || !email?.trim() || !message?.trim()) {
      res.status(400).json({ error: 'Name, email, and message are required.' });
      return;
    }

    const db = readDb();
    const inquiry = {
      id: `inq-${Date.now()}`,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: (phone || '').trim(),
      organizationName: (organizationName || '').trim(),
      inquiryType: inquiryType || 'general',
      city: (city || 'Lahore').trim(),
      message: message.trim(),
      createdAt: new Date().toISOString(),
    };
    db.inquiries.unshift(inquiry);
    pushNotification(db, {
      roleTarget: 'admin',
      title: 'New Public Partnership Inquiry',
      message: `${inquiry.name} (${inquiry.organizationName || inquiry.inquiryType}) submitted an inquiry.`,
      eventType: 'INQUIRY_RECEIVED',
    });
    writeDb(db);
    res.status(201).json(inquiry);
  });

  // ── Authentication & Role Onboarding ─────────────────────────────────────────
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
    } = req.body as {
      fullName?: string;
      email?: string;
      password?: string;
      role?: string;
      orgName?: string;
      city?: string;
      zone?: string;
      address?: string;
      phone?: string;
      businessType?: string;
      dailyCapacityKg?: number;
      coldChainAvailable?: boolean;
      dietaryPreferences?: string[];
      vehicleType?: 'motorbike' | 'car' | 'van' | 'bicycle';
      carryingCapacityKg?: number;
      hasInsulatedBox?: boolean;
    };

    if (!fullName?.trim() || !email?.trim() || !password || password.length < 8) {
      res.status(400).json({
        error: 'Full name, valid email, and password (at least 8 characters) are required.',
      });
      return;
    }

    // Security rule: public registration cannot create admin accounts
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
    const { email, password, accessCode } = req.body as {
      email?: string;
      password?: string;
      accessCode?: string;
    };

    const configuredCode = process.env.ADMIN_ACCESS_CODE;
    if (!configuredCode) {
      res.status(503).json({
        error:
          'ADMIN_ACCESS_CODE is not configured in environment secrets. Set ADMIN_ACCESS_CODE in Settings > Secrets to authorize administrator provisioning.',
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

  app.post('/api/auth/forgot-password', (req, res) => {
    const { email } = req.body as { email?: string };
    if (!email?.trim()) {
      res.status(400).json({ error: 'Email is required.' });
      return;
    }
    const db = readDb();
    const exists = db.users.some((u) => u.email === email.trim().toLowerCase());
    res.json({
      accepted: true,
      message: exists
        ? 'Password reset instructions queued. Note: transactional email requires RESEND_API_KEY configuration.'
        : 'If an account matches this email, reset instructions will be sent once transactional email is configured.',
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const user = req.authUser!;
    const organization = user.organizationId
      ? db.organizations.find((o) => o.id === user.organizationId) ?? null
      : null;
    res.json({ user, organization });
  });

  app.patch('/api/organizations/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!user.organizationId) {
      res.status(400).json({ error: 'No organization profile attached to this account.' });
      return;
    }
    const db = readDb();
    const org = db.organizations.find((o) => o.id === user.organizationId);
    if (!org) {
      res.status(404).json({ error: 'Organization not found.' });
      return;
    }

    const { dailyCapacityKg, coldChainAvailable, dietaryPreferences, isAvailable, carryingCapacityKg } =
      req.body as Partial<OrganizationProfile>;

    if (org.role === 'ngo') {
      if (typeof dailyCapacityKg === 'number' && dailyCapacityKg >= 0) {
        const used = (org.dailyCapacityKg ?? 0) - (org.remainingCapacityKg ?? 0);
        org.dailyCapacityKg = dailyCapacityKg;
        org.remainingCapacityKg = Math.max(0, dailyCapacityKg - Math.max(0, used));
      }
      if (typeof coldChainAvailable === 'boolean') org.coldChainAvailable = coldChainAvailable;
      if (Array.isArray(dietaryPreferences)) org.dietaryPreferences = dietaryPreferences;
    }
    if (org.role === 'volunteer') {
      if (typeof isAvailable === 'boolean') org.isAvailable = isAvailable;
      if (typeof carryingCapacityKg === 'number' && carryingCapacityKg > 0) {
        org.carryingCapacityKg = carryingCapacityKg;
      }
    }
    org.updatedAt = new Date().toISOString();
    writeDb(db);
    res.json(org);
  });

  // ── Donations & Food Safety ──────────────────────────────────────────────────
  app.get('/api/donations', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const user = req.authUser!;
    if (user.role === 'admin') {
      res.json(db.donations);
      return;
    }
    if (user.role === 'donor') {
      res.json(db.donations.filter((d) => d.donorOrgId === user.organizationId));
      return;
    }
    if (user.role === 'ngo') {
      const org = db.organizations.find((o) => o.id === user.organizationId);
      if (!org || org.verificationStatus !== 'verified') {
        res.json([]);
        return;
      }
      res.json(
        db.donations.filter(
          (d) =>
            !d.isDraft &&
            d.safetyStatus === 'ELIGIBLE' &&
            d.totalQuantityKg - d.allocatedQuantityKg > 0
        )
      );
      return;
    }
    res.json([]);
  });

  app.post(
    '/api/donations',
    requireAuth,
    requireRole('donor'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const db = readDb();
      const org = db.organizations.find((o) => o.id === user.organizationId);
      if (!org) {
        res.status(400).json({ error: 'Donor organization profile missing.' });
        return;
      }
      if (org.verificationStatus !== 'verified') {
        res.status(403).json({
          error:
            'Your donor organization is pending administrator verification. An administrator must verify your organization before publishing live donations.',
        });
        return;
      }

      const body = req.body as Partial<DonationRecord>;
      const isDraft = Boolean(body.isDraft);
      const items = Array.isArray(body.items) && body.items.length > 0
        ? body.items
        : [
            {
              name: body.title || '',
              category: body.category || 'Cooked meals',
              quantityKg: Number(body.totalQuantityKg) || 0,
              unit: body.unit || 'kg',
              allergens: Array.isArray(body.allergens) ? body.allergens : [],
              ingredients: '',
            },
          ];

      const totalQuantityKg =
        Number(body.totalQuantityKg) ||
        items.reduce((s, item) => s + (Number(item.quantityKg) || 0), 0);

      const nowIso = new Date().toISOString();
      const donationId = `don-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const code = `RP-DON-${100 + db.donations.length + 1}`;

      const draftRecord: DonationRecord = {
        id: donationId,
        code,
        donorOrgId: org.id,
        donorOrgName: org.name,
        createdByUserId: user.id,
        title: (body.title || items[0]?.name || '').trim(),
        category: (body.category || items[0]?.category || 'Cooked meals').trim(),
        description: (body.description || '').trim(),
        items,
        totalQuantityKg,
        allocatedQuantityKg: 0,
        unit: body.unit || 'kg',
        preparedAt: body.preparedAt || '',
        expiresAt: body.expiresAt || '',
        storageCondition: (body.storageCondition as StorageCondition) || 'hot_held',
        temperatureCelsius:
          typeof body.temperatureCelsius === 'number' && !Number.isNaN(body.temperatureCelsius)
            ? body.temperatureCelsius
            : undefined,
        packagingType: (body.packagingType || '').trim(),
        allergens: Array.isArray(body.allergens) ? body.allergens : [],
        pickupWindowStart: body.pickupWindowStart || '',
        pickupWindowEnd: body.pickupWindowEnd || '',
        pickupZone: (body.pickupZone || org.zone).trim(),
        pickupAddress: (body.pickupAddress || org.address).trim(),
        notes: body.notes?.trim(),
        photoDataUrl: body.photoDataUrl,
        isDraft,
        safetyStatus: isDraft ? 'INFORMATION_REQUIRED' : 'PENDING_REVIEW',
        aiSuggestions: body.aiSuggestions,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (!isDraft) {
        const det = evaluateDeterministicSafety(draftRecord);
        const assessment = buildSafetyAssessmentRecord(donationId, det);
        draftRecord.safetyStatus = det.status;
        draftRecord.safetyAssessmentId = assessment.id;
        db.safetyAssessments.unshift(assessment);

        if (det.status === 'REQUIRES_HUMAN_REVIEW') {
          pushNotification(db, {
            roleTarget: 'admin',
            title: 'Food Safety Review Required',
            message: `${draftRecord.code} (${draftRecord.title}) flagged for human safety inspection.`,
            eventType: 'SAFETY_REVIEW_REQUIRED',
          });
        } else if (det.status === 'ELIGIBLE') {
          pushNotification(db, {
            roleTarget: 'ngo',
            title: 'Eligible Surplus Available',
            message: `${draftRecord.donorOrgName} reported ${draftRecord.totalQuantityKg} kg in ${draftRecord.pickupZone}.`,
            eventType: 'DONATION_ELIGIBLE',
          });
        }
      }

      db.donations.unshift(draftRecord);
      appendAuditLog(db, {
        actorUserId: user.id,
        actorRole: user.role,
        action: isDraft ? 'DONATION_DRAFT_SAVED' : 'DONATION_SUBMITTED',
        resourceType: 'donation',
        resourceId: donationId,
        details: `${draftRecord.code}: ${draftRecord.totalQuantityKg} kg (${draftRecord.safetyStatus}).`,
      });
      writeDb(db);
      res.status(201).json(draftRecord);
    }
  );

  // ── AI Endpoints (Versioned /api/v1/ai/*) ────────────────────────────────────
  app.post(
    '/api/v1/ai/classify-food',
    requireAuth,
    requireRole('donor', 'admin'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const { title, description, category, packagingType, photoDataUrl } = req.body as {
          title?: string;
          description?: string;
          category?: string;
          packagingType?: string;
          photoDataUrl?: string;
        };

        if (!title?.trim()) {
          res.status(400).json({ error: 'Food name is required for Detection Agent analysis.' });
          return;
        }

        const result = await runDetectionAgent({
          title,
          description: description || '',
          category: category || 'Other',
          packagingType: packagingType || 'Not specified',
          photoDataUrl,
        });

        const db = readDb();
        const nowIso = new Date().toISOString();
        const run: AgentRun = {
          id: `run-${Date.now()}`,
          agent: 'Detection Agent',
          trigger: `Classify food intake: ${title}`,
          inputSummary: `Title: ${title}, Category: ${category || 'Unspecified'}, Has Photo: ${Boolean(photoDataUrl)}`,
          outputSummary: result.summary,
          toolCalls: ['gemini.generateContent(gemini-4-hydrogen, multimodal)'],
          status: 'completed',
          retryCount: 0,
          latencyMs: result.latencyMs,
          tokenUsage: result.tokenUsage,
          model: 'gemini-4-hydrogen',
          startedAt: new Date(Date.now() - result.latencyMs).toISOString(),
          endedAt: nowIso,
        };
        db.agentRuns.unshift(run);
        writeDb(db);
        res.json(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Detection Agent failed.';
        res.status(message.includes('GEMINI_API_KEY') ? 503 : 500).json({ error: message });
      }
    }
  );

  app.post(
    '/api/v1/ai/analyze-donation',
    requireAuth,
    requireRole('donor', 'admin'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const { donationId } = req.body as { donationId?: string };
        const db = readDb();
        const donation = db.donations.find((d) => d.id === donationId);
        if (!donation) {
          res.status(404).json({ error: 'Donation not found.' });
          return;
        }

        const det = evaluateDeterministicSafety(donation);
        donation.safetyStatus = det.status;
        const verifiedNgos = db.organizations.filter(
          (o) => o.role === 'ngo' && o.verificationStatus === 'verified'
        );

        const aiOut = await runSafetyAndMatchingOrchestrator(donation, det, verifiedNgos);
        const nowIso = new Date().toISOString();

        // Replace prior recommended (unresponded) matches for this donation
        db.matches = db.matches.filter(
          (m) => !(m.donationId === donation.id && m.status === 'recommended')
        );

        const createdMatches: DonationMatch[] = aiOut.recommendations.map((rec, idx) => ({
          id: `mat-${Date.now()}-${idx}`,
          donationId: donation.id,
          ngoId: rec.ngoId,
          ngoName: rec.ngoName,
          ngoZone: rec.ngoZone,
          allocatedKg: rec.allocatedKg,
          matchScore: rec.matchScore,
          rationale: rec.rationale,
          status: 'recommended',
        }));

        db.matches.unshift(...createdMatches);

        const assessment = buildSafetyAssessmentRecord(
          donation.id,
          det,
          aiOut.safetyReviewNote
        );
        donation.safetyAssessmentId = assessment.id;
        donation.updatedAt = nowIso;
        db.safetyAssessments.unshift(assessment);

        const run: AgentRun = {
          id: `run-${Date.now()}`,
          agent: 'Orchestrator Agent',
          donationId: donation.id,
          trigger: `Analyze & match ${donation.code}`,
          inputSummary: `${donation.totalQuantityKg}kg ${donation.category} (${det.status})`,
          outputSummary: aiOut.orchestratorSummary,
          toolCalls: ['SafetyRulesEngine', 'MatchingAgent(verified_ngos)', 'gemini-4-hydrogen'],
          status:
            det.status === 'REQUIRES_HUMAN_REVIEW' ? 'awaiting_human_approval' : 'completed',
          retryCount: 0,
          latencyMs: aiOut.latencyMs,
          tokenUsage: aiOut.tokenUsage,
          model: 'gemini-4-hydrogen',
          startedAt: new Date(Date.now() - aiOut.latencyMs).toISOString(),
          endedAt: nowIso,
        };
        db.agentRuns.unshift(run);
        writeDb(db);

        res.json({
          donation,
          assessment,
          matches: createdMatches,
          orchestratorSummary: aiOut.orchestratorSummary,
          run,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Orchestrator Agent failed.';
        res.status(message.includes('GEMINI_API_KEY') ? 503 : 500).json({ error: message });
      }
    }
  );

  // ── NGO Matching, Claiming & Food Requests ───────────────────────────────────
  app.get('/api/matches', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const user = req.authUser!;
    if (user.role === 'admin') {
      res.json(db.matches);
      return;
    }
    if (user.role === 'ngo') {
      res.json(db.matches.filter((m) => m.ngoId === user.organizationId));
      return;
    }
    if (user.role === 'donor') {
      const myDonationIds = new Set(
        db.donations.filter((d) => d.donorOrgId === user.organizationId).map((d) => d.id)
      );
      res.json(db.matches.filter((m) => myDonationIds.has(m.donationId)));
      return;
    }
    res.json([]);
  });

  app.post(
    '/api/donations/:id/claim',
    requireAuth,
    requireRole('ngo'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const db = readDb();
      const ngo = db.organizations.find((o) => o.id === user.organizationId);
      if (!ngo || ngo.verificationStatus !== 'verified') {
        res.status(403).json({
          error: 'Your NGO must be verified by an administrator before claiming donations.',
        });
        return;
      }

      const donation = db.donations.find((d) => d.id === req.params.id);
      if (!donation || donation.isDraft) {
        res.status(404).json({ error: 'Donation not found.' });
        return;
      }
      if (donation.safetyStatus !== 'ELIGIBLE') {
        res.status(400).json({ error: `Donation is not eligible (${donation.safetyStatus}).` });
        return;
      }

      const availableKg = Number((donation.totalQuantityKg - donation.allocatedQuantityKg).toFixed(1));
      const requestedKg = Number(req.body?.requestedKg ?? availableKg);

      if (availableKg <= 0) {
        res.status(409).json({ error: 'This donation has already been fully allocated.' });
        return;
      }
      if (requestedKg <= 0 || requestedKg > availableKg) {
        res.status(400).json({
          error: `Requested quantity (${requestedKg} kg) exceeds available unallocated food (${availableKg} kg).`,
        });
        return;
      }
      if ((ngo.remainingCapacityKg ?? 0) < requestedKg) {
        res.status(400).json({
          error: `Requested quantity exceeds your NGO's remaining daily capacity (${ngo.remainingCapacityKg ?? 0} kg).`,
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const matchId = `mat-${Date.now()}`;
      const match: DonationMatch = {
        id: matchId,
        donationId: donation.id,
        ngoId: ngo.id,
        ngoName: ngo.name,
        ngoZone: ngo.zone,
        allocatedKg: requestedKg,
        matchScore: 100,
        rationale: 'Directly accepted by verified NGO kitchen within capacity.',
        status: 'accepted',
        respondedAt: nowIso,
      };
      db.matches.unshift(match);

      donation.allocatedQuantityKg = Number((donation.allocatedQuantityKg + requestedKg).toFixed(1));
      donation.updatedAt = nowIso;
      ngo.remainingCapacityKg = Number(((ngo.remainingCapacityKg ?? 0) - requestedKg).toFixed(1));

      const missionId = `mis-${Date.now()}`;
      const mission: RescueMission = {
        id: missionId,
        code: `RP-MIS-${100 + db.missions.length + 1}`,
        donationId: donation.id,
        matchId,
        donorOrgId: donation.donorOrgId,
        donorOrgName: donation.donorOrgName,
        ngoOrgId: ngo.id,
        ngoOrgName: ngo.name,
        foodTitle: donation.title,
        allocatedKg: requestedKg,
        pickupZone: donation.pickupZone,
        pickupAddress: donation.pickupAddress,
        deliveryZone: ngo.zone,
        deliveryAddress: ngo.address,
        pickupWindow: `${donation.pickupWindowStart || 'Now'} – ${donation.pickupWindowEnd || 'Closing'}`,
        transportRequirement:
          donation.storageCondition === 'refrigerated' || donation.storageCondition === 'frozen'
            ? 'Cold-chain insulated carrier'
            : 'Sealed food-grade thermal carrier',
        status: 'PICKUP_PENDING',
        pickupToken: `RP-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`,
        pickupTokenUsed: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      db.missions.unshift(mission);
      db.missionEvents.unshift({
        id: `evt-${Date.now()}`,
        missionId,
        status: 'PICKUP_PENDING',
        actorName: ngo.name,
        actorRole: 'ngo',
        note: `Accepted ${requestedKg} kg allocation; awaiting volunteer courier assignment.`,
        createdAt: nowIso,
      });

      pushNotification(db, {
        orgId: donation.donorOrgId,
        title: 'Recipient Accepted Allocation',
        message: `${ngo.name} accepted ${requestedKg} kg of ${donation.title} (${mission.code}).`,
        eventType: 'RECIPIENT_ACCEPTED',
      });
      pushNotification(db, {
        roleTarget: 'volunteer',
        title: 'New Pickup Available',
        message: `${mission.code}: ${requestedKg} kg from ${donation.pickupZone} to ${ngo.zone}.`,
        eventType: 'VOLUNTEER_MISSION_OPEN',
      });

      appendAuditLog(db, {
        actorUserId: user.id,
        actorRole: 'ngo',
        action: 'DONATION_CLAIMED',
        resourceType: 'mission',
        resourceId: missionId,
        details: `${ngo.name} claimed ${requestedKg} kg from ${donation.code}.`,
      });

      writeDb(db);
      res.status(201).json({ match, mission });
    }
  );

  app.post(
    '/api/matches/:matchId/respond',
    requireAuth,
    requireRole('ngo'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const { decision } = req.body as { decision?: 'accept' | 'reject' };
      const db = readDb();
      const match = db.matches.find((m) => m.id === req.params.matchId);
      if (!match || match.ngoId !== user.organizationId) {
        res.status(404).json({ error: 'Match recommendation not found for your organization.' });
        return;
      }
      if (match.status !== 'recommended') {
        res.status(409).json({ error: `Match already responded (${match.status}).` });
        return;
      }

      const nowIso = new Date().toISOString();
      if (decision === 'reject') {
        match.status = 'rejected';
        match.respondedAt = nowIso;
        pushNotification(db, {
          roleTarget: 'admin',
          title: 'NGO Declined Recommendation',
          message: `${match.ngoName} declined allocation for donation ${match.donationId}.`,
          eventType: 'RECIPIENT_REJECTED',
        });
        writeDb(db);
        res.json({ match });
        return;
      }

      const donation = db.donations.find((d) => d.id === match.donationId);
      const ngo = db.organizations.find((o) => o.id === match.ngoId);
      if (!donation || !ngo) {
        res.status(404).json({ error: 'Associated donation or NGO missing.' });
        return;
      }

      const availableKg = donation.totalQuantityKg - donation.allocatedQuantityKg;
      if (match.allocatedKg > availableKg) {
        res.status(409).json({
          error: `Insufficient remaining quantity (${availableKg} kg left).`,
        });
        return;
      }

      match.status = 'accepted';
      match.respondedAt = nowIso;
      donation.allocatedQuantityKg = Number(
        (donation.allocatedQuantityKg + match.allocatedKg).toFixed(1)
      );
      donation.updatedAt = nowIso;
      ngo.remainingCapacityKg = Number(
        Math.max(0, (ngo.remainingCapacityKg ?? 0) - match.allocatedKg).toFixed(1)
      );

      const missionId = `mis-${Date.now()}`;
      const mission: RescueMission = {
        id: missionId,
        code: `RP-MIS-${100 + db.missions.length + 1}`,
        donationId: donation.id,
        matchId: match.id,
        donorOrgId: donation.donorOrgId,
        donorOrgName: donation.donorOrgName,
        ngoOrgId: ngo.id,
        ngoOrgName: ngo.name,
        foodTitle: donation.title,
        allocatedKg: match.allocatedKg,
        pickupZone: donation.pickupZone,
        pickupAddress: donation.pickupAddress,
        deliveryZone: ngo.zone,
        deliveryAddress: ngo.address,
        pickupWindow: `${donation.pickupWindowStart || 'Now'} – ${donation.pickupWindowEnd || 'Closing'}`,
        transportRequirement:
          donation.storageCondition === 'refrigerated' || donation.storageCondition === 'frozen'
            ? 'Cold-chain insulated carrier'
            : 'Sealed food-grade thermal carrier',
        status: 'PICKUP_PENDING',
        pickupToken: `RP-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`,
        pickupTokenUsed: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.missions.unshift(mission);
      db.missionEvents.unshift({
        id: `evt-${Date.now()}`,
        missionId,
        status: 'PICKUP_PENDING',
        actorName: ngo.name,
        actorRole: 'ngo',
        note: `Accepted AI match (${match.matchScore}%) for ${match.allocatedKg} kg.`,
        createdAt: nowIso,
      });
      writeDb(db);
      res.json({ match, mission });
    }
  );

  app.get('/api/ngo/requests', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const user = req.authUser!;
    if (user.role === 'ngo') {
      res.json(db.ngoRequests.filter((r) => r.ngoOrgId === user.organizationId));
      return;
    }
    res.json(db.ngoRequests);
  });

  app.post(
    '/api/ngo/requests',
    requireAuth,
    requireRole('ngo'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const db = readDb();
      const ngo = db.organizations.find((o) => o.id === user.organizationId);
      if (!ngo) {
        res.status(400).json({ error: 'NGO profile missing.' });
        return;
      }
      const { foodCategory, requiredKg, beneficiaryCount, urgency, dietaryRestrictions, pickupPreference } =
        req.body as {
          foodCategory?: string;
          requiredKg?: number;
          beneficiaryCount?: number;
          urgency?: 'normal' | 'high' | 'urgent';
          dietaryRestrictions?: string;
          pickupPreference?: 'volunteer_delivery' | 'ngo_pickup';
        };
      if (!foodCategory || !requiredKg || Number(requiredKg) <= 0) {
        res.status(400).json({ error: 'Food category and positive required kg are required.' });
        return;
      }
      const reqItem = {
        id: `nreq-${Date.now()}`,
        ngoOrgId: ngo.id,
        ngoOrgName: ngo.name,
        zone: ngo.zone,
        foodCategory,
        requiredKg: Number(requiredKg),
        beneficiaryCount: Number(beneficiaryCount) || 50,
        urgency: urgency || 'normal',
        dietaryRestrictions: (dietaryRestrictions || 'Halal').trim(),
        pickupPreference: pickupPreference || 'volunteer_delivery',
        status: 'open' as const,
        createdAt: new Date().toISOString(),
      };
      db.ngoRequests.unshift(reqItem);
      writeDb(db);
      res.status(201).json(reqItem);
    }
  );

  // ── Missions & Volunteer Verification ────────────────────────────────────────
  app.get('/api/missions', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const user = req.authUser!;
    if (user.role === 'admin') {
      res.json(db.missions);
      return;
    }
    if (user.role === 'donor') {
      res.json(db.missions.filter((m) => m.donorOrgId === user.organizationId));
      return;
    }
    if (user.role === 'ngo') {
      res.json(db.missions.filter((m) => m.ngoOrgId === user.organizationId));
      return;
    }
    if (user.role === 'volunteer') {
      const org = db.organizations.find((o) => o.id === user.organizationId);
      if (!org || org.verificationStatus !== 'verified') {
        res.json([]);
        return;
      }
      res.json(
        db.missions.filter(
          (m) => m.status === 'PICKUP_PENDING' || m.volunteerUserId === user.id
        )
      );
      return;
    }
    res.json([]);
  });

  app.get('/api/missions/:id/events', requireAuth, (req, res) => {
    const db = readDb();
    res.json(db.missionEvents.filter((e) => e.missionId === req.params.id));
  });

  app.post(
    '/api/missions/:id/claim',
    requireAuth,
    requireRole('volunteer'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const db = readDb();
      const volOrg = db.organizations.find((o) => o.id === user.organizationId);
      if (!volOrg || volOrg.verificationStatus !== 'verified') {
        res.status(403).json({ error: 'Volunteer verification is required before claiming runs.' });
        return;
      }

      const mission = db.missions.find((m) => m.id === req.params.id);
      if (!mission) {
        res.status(404).json({ error: 'Mission not found.' });
        return;
      }
      if (mission.status !== 'PICKUP_PENDING') {
        res.status(409).json({ error: 'Mission is no longer available for pickup assignment.' });
        return;
      }
      if ((volOrg.carryingCapacityKg ?? 25) < mission.allocatedKg) {
        res.status(400).json({
          error: `Mission weight (${mission.allocatedKg} kg) exceeds your registered carrying capacity (${volOrg.carryingCapacityKg ?? 25} kg).`,
        });
        return;
      }

      const nowIso = new Date().toISOString();
      mission.volunteerUserId = user.id;
      mission.volunteerOrgId = volOrg.id;
      mission.volunteerName = user.fullName;
      mission.status = 'PICKUP_ASSIGNED';
      mission.updatedAt = nowIso;

      db.missionEvents.unshift({
        id: `evt-${Date.now()}`,
        missionId: mission.id,
        status: 'PICKUP_ASSIGNED',
        actorName: user.fullName,
        actorRole: 'volunteer',
        note: `Volunteer claimed mission (${volOrg.vehicleType || 'courier'}).`,
        createdAt: nowIso,
      });

      pushNotification(db, {
        orgId: mission.donorOrgId,
        title: 'Volunteer Assigned',
        message: `${user.fullName} claimed pickup for ${mission.code}.`,
        eventType: 'VOLUNTEER_ASSIGNED',
      });
      writeDb(db);
      res.json(mission);
    }
  );

  app.post(
    '/api/missions/:id/verify-pickup',
    requireAuth,
    requireRole('volunteer', 'donor'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const { pickupToken, collectedKg } = req.body as {
        pickupToken?: string;
        collectedKg?: number;
      };
      const db = readDb();
      const mission = db.missions.find((m) => m.id === req.params.id);
      if (!mission) {
        res.status(404).json({ error: 'Mission not found.' });
        return;
      }
      if (mission.pickupTokenUsed) {
        res.status(409).json({ error: 'Pickup token has already been used (replay blocked).' });
        return;
      }
      if (!pickupToken || pickupToken.trim() !== mission.pickupToken) {
        res.status(400).json({ error: 'Invalid pickup verification token.' });
        return;
      }

      const nowIso = new Date().toISOString();
      mission.pickupTokenUsed = true;
      mission.pickupVerifiedAt = nowIso;
      mission.collectedKg = Number(collectedKg ?? mission.allocatedKg);
      mission.status = 'COLLECTED';
      mission.updatedAt = nowIso;

      db.missionEvents.unshift({
        id: `evt-${Date.now()}`,
        missionId: mission.id,
        status: 'COLLECTED',
        actorName: user.fullName,
        actorRole: user.role,
        note: `One-time pickup token verified; ${mission.collectedKg} kg collected from donor.`,
        createdAt: nowIso,
      });
      writeDb(db);
      res.json(mission);
    }
  );

  app.post(
    '/api/missions/:id/deliver',
    requireAuth,
    requireRole('volunteer', 'ngo'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const { deliveredKg, evidenceNotes, discrepancyNotes, deliveryPhotoDataUrl } = req.body as {
        deliveredKg?: number;
        evidenceNotes?: string;
        discrepancyNotes?: string;
        deliveryPhotoDataUrl?: string;
      };

      const db = readDb();
      const mission = db.missions.find((m) => m.id === req.params.id);
      if (!mission) {
        res.status(404).json({ error: 'Mission not found.' });
        return;
      }
      if (mission.status !== 'COLLECTED' && mission.status !== 'DELIVERED') {
        res.status(400).json({ error: 'Pickup must be verified before confirming delivery.' });
        return;
      }
      if (typeof deliveredKg !== 'number' || deliveredKg <= 0) {
        res.status(400).json({ error: 'Actual delivered quantity (kg) is required.' });
        return;
      }

      const nowIso = new Date().toISOString();
      mission.deliveredKg = deliveredKg;
      mission.deliveryVerifiedAt = nowIso;
      mission.deliveryEvidenceNotes = (evidenceNotes || '').trim();
      mission.discrepancyNotes = discrepancyNotes?.trim();
      mission.deliveryPhotoDataUrl = deliveryPhotoDataUrl;
      mission.status = 'DELIVERED';
      mission.updatedAt = nowIso;

      db.missionEvents.unshift({
        id: `evt-${Date.now()}`,
        missionId: mission.id,
        status: 'DELIVERED',
        actorName: user.fullName,
        actorRole: user.role,
        note: `Recorded ${deliveredKg} kg delivered; ready for Verification Agent audit.`,
        createdAt: nowIso,
      });
      writeDb(db);
      res.json(mission);
    }
  );

  app.post(
    '/api/v1/ai/verify-delivery',
    requireAuth,
    requireRole('ngo', 'volunteer', 'admin'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const { missionId } = req.body as { missionId?: string };
        const db = readDb();
        const mission = db.missions.find((m) => m.id === missionId);
        if (!mission) {
          res.status(404).json({ error: 'Mission not found.' });
          return;
        }
        if (mission.status !== 'DELIVERED' || !mission.deliveredKg) {
          res.status(400).json({
            error: 'Delivery receipt and actual weight must be recorded prior to AI verification.',
          });
          return;
        }

        const audit = await runVerificationAgent(
          mission,
          mission.deliveredKg,
          mission.deliveryEvidenceNotes || 'Recipient confirmed receipt.'
        );
        const nowIso = new Date().toISOString();
        mission.verificationSummary = audit.verificationSummary;
        mission.status = audit.verified ? 'VERIFIED' : 'FAILED';
        mission.updatedAt = nowIso;

        db.missionEvents.unshift({
          id: `evt-${Date.now()}`,
          missionId: mission.id,
          status: mission.status,
          actorName: 'Verification Agent',
          actorRole: 'system',
          note: audit.verificationSummary,
          createdAt: nowIso,
        });

        db.agentRuns.unshift({
          id: `run-${Date.now()}`,
          agent: 'Verification Agent',
          missionId: mission.id,
          donationId: mission.donationId,
          trigger: `Verify delivery for ${mission.code}`,
          inputSummary: `Allocated ${mission.allocatedKg} kg, Delivered ${mission.deliveredKg} kg`,
          outputSummary: audit.verificationSummary,
          toolCalls: ['CustodyTokenAudit', 'gemini-4-hydrogen'],
          status: 'completed',
          retryCount: 0,
          latencyMs: audit.latencyMs,
          tokenUsage: audit.tokenUsage,
          model: 'gemini-4-hydrogen',
          startedAt: new Date(Date.now() - audit.latencyMs).toISOString(),
          endedAt: nowIso,
        });

        writeDb(db);
        res.json({ mission, audit });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Verification Agent failed.';
        res.status(message.includes('GEMINI_API_KEY') ? 503 : 500).json({ error: message });
      }
    }
  );

  app.post(
    '/api/missions/:id/transition',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const { status, reason } = req.body as { status?: MissionStatus; reason?: string };
      if (status !== 'CANCELLED' && status !== 'FAILED') {
        res.status(400).json({ error: 'Only CANCELLED or FAILED transitions allowed here.' });
        return;
      }
      const db = readDb();
      const mission = db.missions.find((m) => m.id === req.params.id);
      if (!mission) {
        res.status(404).json({ error: 'Mission not found.' });
        return;
      }

      const nowIso = new Date().toISOString();
      mission.status = status;
      mission.updatedAt = nowIso;

      // Return uncollected allocation back to donation & NGO capacity
      if (!mission.pickupTokenUsed) {
        const donation = db.donations.find((d) => d.id === mission.donationId);
        const ngo = db.organizations.find((o) => o.id === mission.ngoOrgId);
        if (donation) {
          donation.allocatedQuantityKg = Math.max(
            0,
            Number((donation.allocatedQuantityKg - mission.allocatedKg).toFixed(1))
          );
        }
        if (ngo) {
          ngo.remainingCapacityKg = Number(
            ((ngo.remainingCapacityKg ?? 0) + mission.allocatedKg).toFixed(1)
          );
        }
      }

      db.missionEvents.unshift({
        id: `evt-${Date.now()}`,
        missionId: mission.id,
        status,
        actorName: user.fullName,
        actorRole: user.role,
        note: reason || `Mission marked ${status}.`,
        createdAt: nowIso,
      });
      writeDb(db);
      res.json(mission);
    }
  );

  // ── Admin & AI Command Center ────────────────────────────────────────────────
  app.get(
    '/api/admin/overview',
    requireAuth,
    requireRole('admin'),
    (_req, res) => {
      const db = readDb();
      res.json({
        metrics: computeMetrics(db),
        users: db.users.map(toSafeUser),
        organizations: db.organizations,
        donations: db.donations,
        safetyAssessments: db.safetyAssessments,
        missions: db.missions,
        agentRuns: db.agentRuns,
        forecasts: db.forecasts,
        inquiries: db.inquiries,
        auditLogs: db.auditLogs,
      });
    }
  );

  app.patch(
    '/api/admin/organizations/:id/verify',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const { status } = req.body as { status?: 'verified' | 'rejected' };
      if (status !== 'verified' && status !== 'rejected') {
        res.status(400).json({ error: 'Status must be verified or rejected.' });
        return;
      }
      const db = readDb();
      const org = db.organizations.find((o) => o.id === req.params.id);
      if (!org) {
        res.status(404).json({ error: 'Organization not found.' });
        return;
      }
      const nowIso = new Date().toISOString();
      org.verificationStatus = status;
      org.verifiedAt = nowIso;
      org.verifiedBy = user.email;
      org.updatedAt = nowIso;

      appendAuditLog(db, {
        actorUserId: user.id,
        actorRole: 'admin',
        action: `ORG_${status.toUpperCase()}`,
        resourceType: 'organization',
        resourceId: org.id,
        details: `${org.name} (${org.role}) marked ${status}.`,
      });
      pushNotification(db, {
        orgId: org.id,
        title: `Organization ${status === 'verified' ? 'Verified' : 'Rejected'}`,
        message:
          status === 'verified'
            ? `${org.name} is now verified for live RescuePlate AI operations.`
            : `${org.name} verification was declined by an administrator.`,
        eventType: 'ORG_VERIFICATION_UPDATED',
      });
      writeDb(db);
      res.json(org);
    }
  );

  app.patch(
    '/api/admin/donations/:id/safety',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const { status, reviewerNotes } = req.body as {
        status?: 'ELIGIBLE' | 'REJECTED';
        reviewerNotes?: string;
      };
      if (status !== 'ELIGIBLE' && status !== 'REJECTED') {
        res.status(400).json({ error: 'Safety decision must be ELIGIBLE or REJECTED.' });
        return;
      }
      const db = readDb();
      const donation = db.donations.find((d) => d.id === req.params.id);
      if (!donation) {
        res.status(404).json({ error: 'Donation not found.' });
        return;
      }
      const nowIso = new Date().toISOString();
      donation.safetyStatus = status;
      donation.updatedAt = nowIso;

      db.safetyAssessments.unshift({
        id: `saf-${Date.now()}`,
        donationId: donation.id,
        status,
        riskLevel: status === 'ELIGIBLE' ? 'low' : 'high',
        deterministicFlags: [`Human safety review: ${status}`],
        missingFields: [],
        reviewerId: user.id,
        reviewerNotes: reviewerNotes?.trim() || `Reviewed by ${user.email}.`,
        assessedAt: nowIso,
      });

      appendAuditLog(db, {
        actorUserId: user.id,
        actorRole: 'admin',
        action: `SAFETY_${status}`,
        resourceType: 'donation',
        resourceId: donation.id,
        details: `${donation.code} marked ${status}: ${reviewerNotes || 'No note'}`,
      });
      writeDb(db);
      res.json(donation);
    }
  );

  app.get('/api/v1/agents/runs', requireAuth, requireRole('admin'), (_req, res) => {
    const db = readDb();
    res.json({ runs: db.agentRuns, forecasts: db.forecasts });
  });

  app.get('/api/v1/agents/runs/:runId', requireAuth, requireRole('admin'), (req, res) => {
    const db = readDb();
    const run = db.agentRuns.find((r) => r.id === req.params.runId);
    if (!run) {
      res.status(404).json({ error: 'Agent run not found.' });
      return;
    }
    res.json(run);
  });

  app.post(
    '/api/v1/ai/forecast-demand',
    requireAuth,
    requireRole('admin'),
    async (_req, res) => {
      try {
        const db = readDb();
        const result = await runForecastingAgent(db.donations, db.missions);
        const nowIso = new Date().toISOString();
        db.forecasts = result.forecasts;
        db.agentRuns.unshift({
          id: `run-${Date.now()}`,
          agent: 'Forecasting Agent',
          trigger: 'Admin requested supply/demand estimate',
          inputSummary: `${db.donations.length} donations, ${db.missions.length} missions`,
          outputSummary: result.summary,
          toolCalls: result.sufficientData ? ['gemini-4-hydrogen'] : ['DataThresholdCheck'],
          status: 'completed',
          retryCount: 0,
          latencyMs: result.latencyMs,
          tokenUsage: result.tokenUsage,
          model: 'gemini-4-hydrogen',
          startedAt: new Date(Date.now() - result.latencyMs).toISOString(),
          endedAt: nowIso,
        });
        writeDb(db);
        res.json(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Forecasting Agent failed.';
        res.status(message.includes('GEMINI_API_KEY') ? 503 : 500).json({ error: message });
      }
    }
  );

  // ── Notifications ────────────────────────────────────────────────────────────
  app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const user = req.authUser!;
    const filtered = db.notifications.filter(
      (n) =>
        n.userId === user.id ||
        (user.organizationId && n.orgId === user.organizationId) ||
        n.roleTarget === user.role
    );
    res.json(filtered.slice(0, 30));
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req, res) => {
    const db = readDb();
    const n = db.notifications.find((item) => item.id === req.params.id);
    if (n) {
      n.read = true;
      writeDb(db);
    }
    res.json({ ok: true });
  });

  // ── Vite Middleware / Static Assets ──────────────────────────────────────────
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    Boolean(process.env.RAILWAY_ENVIRONMENT) ||
    process.env.BACKEND_ONLY === 'true';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    if (fs.existsSync(indexHtml)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(indexHtml);
      });
    } else {
      app.get('/', (_req, res) => {
        res.json({
          status: 'ok',
          service: 'rescueplate-ai-backend',
          message: 'Backend API is running. Point your Vercel frontend VITE_API_BASE_URL to this service.',
        });
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RescuePlate AI server listening on http://localhost:${PORT}`);
  });
}

startServer();
