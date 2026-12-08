import 'dotenv/config';
import crypto from 'crypto';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { getDb } from './src/db/database.ts';
import {
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
  writeAuditLog,
  type SessionPayload,
} from './src/lib/security.ts';

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

interface CMCRequest extends Request {
  db: ReturnType<typeof getDb>;
  user?: SessionPayload;
}

const VALID_STAGES = [
  'Nouveau prospect',
  'Prospect contacté',
  'Prospect qualifié',
  'Rendez-vous programmé',
  'Offre présentée',
  'Négociation',
  'Contrat conclu',
  'Prospect perdu',
] as const;

// Attach real production database connection
app.use('/api', (req: Request, _res: Response, next: NextFunction) => {
  const cmcReq = req as CMCRequest;
  cmcReq.db = getDb();
  next();
});

function requireAuth(req: Request, res: Response, next: NextFunction) {
  const cmcReq = req as CMCRequest;
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expirée ou invalide.' });
    return;
  }
  const userRow = cmcReq.db
    .prepare('SELECT id, active, role FROM users WHERE id = ?')
    .get(payload.uid) as { id: number; active: number; role: SessionPayload['role'] } | undefined;
  if (!userRow || userRow.active !== 1) {
    res.status(401).json({ error: 'Compte inactif ou introuvable.' });
    return;
  }
  cmcReq.user = { ...payload, role: userRow.role };
  next();
}

function requireRoles(...roles: SessionPayload['role'][]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const cmcReq = req as CMCRequest;
    if (!cmcReq.user || !roles.includes(cmcReq.user.role)) {
      res.status(403).json({ error: 'Droits insuffisants pour cette opération.' });
      return;
    }
    next();
  };
}

function genCode(prefix: string): string {
  const rand = crypto.randomInt(100000, 999999);
  return `${prefix}-${new Date().getFullYear()}-${rand}`;
}

// ==========================================
// 1. AUTH & PRODUCTION FIRST-RUN BOOTSTRAP
// ==========================================

app.get('/api/auth/bootstrap-status', (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const dirCount = cmcReq.db
    .prepare("SELECT COUNT(*) as c FROM users WHERE role = 'direction'")
    .get() as { c: number };
  res.json({
    hasDirectionAdmin: dirCount.c > 0,
    passcodeConfigured: Boolean(process.env.CMC_ADMIN_PASSCODE?.trim()),
    whatsappBusiness: '+242053120342',
  });
});

app.post('/api/auth/bootstrap-admin', (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const dirCount = cmcReq.db
    .prepare("SELECT COUNT(*) as c FROM users WHERE role = 'direction'")
    .get() as { c: number };
  if (dirCount.c > 0) {
    res.status(403).json({ error: 'Un compte Direction Générale existe déjà.' });
    return;
  }

  const { fullName, email, phone, password, passcode } = req.body || {};
  const requiredPasscode = process.env.CMC_ADMIN_PASSCODE?.trim();
  if (requiredPasscode && passcode !== requiredPasscode) {
    res.status(403).json({ error: 'Code d’activation administrateur invalide.' });
    return;
  }
  if (!fullName || !email || !password || String(password).length < 8) {
    res.status(400).json({ error: 'Nom, email et mot de passe (8 caractères min.) requis.' });
    return;
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const cmcCode = genCode('CMC-DIR');
  const hash = hashPassword(String(password));
  try {
    const result = cmcReq.db
      .prepare(`
        INSERT INTO users (cmc_code, full_name, email, phone, role, password_hash, consent_accepted, consent_at)
        VALUES (?, ?, ?, ?, 'direction', ?, 1, datetime('now'))
      `)
      .run(cmcCode, String(fullName).trim(), normalizedEmail, String(phone || '').trim(), hash);

    const uid = result.lastInsertRowid as number;
    writeAuditLog(cmcReq.db, uid, normalizedEmail, 'BOOTSTRAP_ADMIN', 'users', uid, 'Création initiale Direction Générale');
    const token = signSessionToken({ uid, email: normalizedEmail, role: 'direction' });
    res.status(201).json({
      token,
      user: { id: uid, cmc_code: cmcCode, full_name: fullName, email: normalizedEmail, phone: phone || '', role: 'direction' },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'Cet email est déjà utilisé.' });
      return;
    }
    res.status(500).json({ error: 'Erreur lors de la création du compte administrateur.' });
  }
});

app.post('/api/auth/register', (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { fullName, email, phone, password, accountType, consentAccepted } = req.body || {};

  if (!consentAccepted) {
    res.status(400).json({ error: 'Veuillez accepter la politique de confidentialité et les conditions CMC/CEMAC.' });
    return;
  }
  if (!fullName || !email || !password || String(password).length < 6) {
    res.status(400).json({ error: 'Nom complet, email valide et mot de passe (6 caractères min.) requis.' });
    return;
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    res.status(400).json({ error: 'Veuillez saisir une adresse email valide.' });
    return;
  }
  const role: SessionPayload['role'] = accountType === 'participant' ? 'participant' : 'client';
  const cmcCode = genCode(role === 'participant' ? 'CMC-RST' : 'CMC-CLI');
  const hash = hashPassword(String(password));

  try {
    const result = cmcReq.db
      .prepare(`
        INSERT INTO users (cmc_code, full_name, email, phone, role, password_hash, consent_accepted, consent_at)
        VALUES (?, ?, ?, ?, ?, ?, 1, datetime('now'))
      `)
      .run(cmcCode, String(fullName).trim(), normalizedEmail, String(phone || '').trim(), role, hash);

    const uid = result.lastInsertRowid as number;
    writeAuditLog(cmcReq.db, uid, normalizedEmail, 'USER_REGISTER', 'users', uid, `Inscription ${role}`);
    const token = signSessionToken({ uid, email: normalizedEmail, role });
    res.status(201).json({
      token,
      user: { id: uid, cmc_code: cmcCode, full_name: String(fullName).trim(), email: normalizedEmail, phone: String(phone || '').trim(), role },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'Un compte existe déjà avec cet email.' });
      return;
    }
    res.status(500).json({ error: 'Impossible de finaliser l’inscription.' });
  }
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { email, password } = req.body || {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email et mot de passe requis.' });
    return;
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const user = cmcReq.db
    .prepare('SELECT id, cmc_code, full_name, email, phone, role, password_hash, active FROM users WHERE email = ?')
    .get(normalizedEmail) as
    | {
        id: number;
        cmc_code: string;
        full_name: string;
        email: string;
        phone: string;
        role: SessionPayload['role'];
        password_hash: string;
        active: number;
      }
    | undefined;

  if (!user || user.active !== 1 || !verifyPassword(String(password), user.password_hash)) {
    res.status(401).json({ error: 'Identifiants incorrects ou compte désactivé.' });
    return;
  }

  writeAuditLog(cmcReq.db, user.id, user.email, 'USER_LOGIN', 'users', user.id, 'Connexion plateforme CMC');
  const token = signSessionToken({ uid: user.id, email: user.email, role: user.role });
  res.json({
    token,
    user: {
      id: user.id,
      cmc_code: user.cmc_code,
      full_name: user.full_name,
      email: user.email,
      phone: user.phone,
      role: user.role,
    },
  });
});

app.get('/api/auth/me', requireAuth, (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const user = cmcReq.db
    .prepare('SELECT id, cmc_code, full_name, email, phone, role, created_at FROM users WHERE id = ?')
    .get(cmcReq.user!.uid);
  const notifications = cmcReq.db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 20')
    .all(cmcReq.user!.uid);
  res.json({ user, notifications });
});

app.patch('/api/auth/profile', requireAuth, (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { fullName, phone } = req.body || {};
  if (!fullName) {
    res.status(400).json({ error: 'Nom complet requis.' });
    return;
  }
  cmcReq.db
    .prepare('UPDATE users SET full_name = ?, phone = ? WHERE id = ?')
    .run(String(fullName).trim(), String(phone || '').trim(), cmcReq.user!.uid);
  writeAuditLog(cmcReq.db, cmcReq.user!.uid, cmcReq.user!.email, 'PROFILE_UPDATE', 'users', cmcReq.user!.uid);
  const updated = cmcReq.db
    .prepare('SELECT id, cmc_code, full_name, email, phone, role FROM users WHERE id = ?')
    .get(cmcReq.user!.uid);
  res.json({ user: updated });
});

// ==========================================
// 2. PUBLIC ENDPOINTS (15-PAGE SITE)
// ==========================================

app.get('/api/public/overview', (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const departments = cmcReq.db.prepare('SELECT * FROM departments').all();
  const partners = cmcReq.db.prepare("SELECT * FROM partners WHERE status = 'ACTIF' ORDER BY id DESC").all();
  const news = cmcReq.db.prepare('SELECT * FROM news_articles ORDER BY published_date DESC LIMIT 12').all();
  const jobs = cmcReq.db.prepare('SELECT * FROM job_offers WHERE active = 1 ORDER BY id DESC').all();
  const courses = cmcReq.db
    .prepare('SELECT id, code, title, category, instructor_name, price_fcfa, duration_hours, level, summary FROM courses WHERE published = 1 ORDER BY id ASC')
    .all();
  const groups = cmcReq.db
    .prepare("SELECT id, code, name, description, contribution_amount, frequency, duration_months, management_fee_pct, status FROM ristourne_groups WHERE status = 'ACTIF' ORDER BY id DESC")
    .all();

  const siteSettings = cmcReq.db
    .prepare('SELECT institution_name, site_slug, custom_domain, whatsapp_business FROM site_settings WHERE id = 1')
    .get() || {
    institution_name: 'Caisse Mutuelle Conseil',
    site_slug: 'caisse-mutuelle-conseil',
    custom_domain: '',
    whatsapp_business: '+242053120342',
  };

  res.json({
    departments,
    partners,
    news,
    jobs,
    courses,
    groups,
    siteSettings,
    whatsappBusiness: '+242053120342',
  });
});

app.post('/api/public/service-request', (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { requesterName, requesterPhone, requesterEmail, company, departmentCode, serviceType, budgetEstimate, details } =
    req.body || {};

  if (!requesterName || !requesterPhone || !departmentCode || !serviceType || !details) {
    res.status(400).json({ error: 'Veuillez renseigner tous les champs obligatoires.' });
    return;
  }

  // Optional authenticated user link
  let userId: number | null = null;
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const payload = verifySessionToken(authHeader.slice(7).trim());
    if (payload) {
      userId = payload.uid;
    }
  }

  const reqCode = genCode('DEM');
  const leadCode = genCode('CRM');

  const tx = cmcReq.db.transaction(() => {
    const sr = cmcReq.db
      .prepare(`
        INSERT INTO service_requests (request_code, user_id, requester_name, requester_phone, requester_email, company, department_code, service_type, budget_estimate, details, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RECUE')
      `)
      .run(
        reqCode,
        userId,
        String(requesterName).trim(),
        String(requesterPhone).trim(),
        String(requesterEmail || '').trim(),
        String(company || '').trim(),
        String(departmentCode),
        String(serviceType).trim(),
        String(budgetEstimate || '').trim(),
        String(details).trim()
      );

    // Automatically push inbound demand into CRM Pipeline ("Nouveau prospect")
    const defaultAgent = cmcReq.db
      .prepare("SELECT id FROM users WHERE role = 'agent' AND active = 1 ORDER BY id ASC LIMIT 1")
      .get() as { id: number } | undefined;

    cmcReq.db
      .prepare(`
        INSERT INTO crm_leads (lead_code, full_name, company, phone, email, department_code, stage, estimated_value, assigned_agent_id, source, notes)
        VALUES (?, ?, ?, ?, ?, ?, 'Nouveau prospect', 0, ?, 'Site Web CMC', ?)
      `)
      .run(
        leadCode,
        String(requesterName).trim(),
        String(company || '').trim(),
        String(requesterPhone).trim(),
        String(requesterEmail || '').trim(),
        String(departmentCode),
        defaultAgent?.id || null,
        `[${reqCode}] ${serviceType} — ${String(details).slice(0, 240)}`
      );

    writeAuditLog(cmcReq.db, userId, requesterEmail || requesterPhone, 'SERVICE_REQUEST_CREATED', 'service_requests', sr.lastInsertRowid, reqCode);
    return sr.lastInsertRowid;
  });

  const id = tx();
  res.status(201).json({ id, requestCode: reqCode, leadCode, status: 'RECUE' });
});

app.post('/api/public/job-application', (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { offerId, fullName, phone, email, city, motivation } = req.body || {};
  if (!fullName || !phone || !email || !motivation) {
    res.status(400).json({ error: 'Tous les champs de candidature sont obligatoires.' });
    return;
  }
  const result = cmcReq.db
    .prepare(`
      INSERT INTO job_applications (offer_id, full_name, phone, email, city, motivation)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(offerId || null, String(fullName).trim(), String(phone).trim(), String(email).trim(), String(city || 'Brazzaville').trim(), String(motivation).trim());
  writeAuditLog(cmcReq.db, null, String(email), 'JOB_APPLICATION', 'job_applications', result.lastInsertRowid);
  res.status(201).json({ id: result.lastInsertRowid, message: 'Candidature enregistrée avec succès.' });
});

// ==========================================
// 3. CMC RISTOURNE MODULE (ISOLATED LEDGERS)
// ==========================================

function getIsolatedGroupStats(db: ReturnType<typeof getDb>, groupId: number) {
  const contrib = db
    .prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN status = 'CONFIRME_COMPTA' THEN amount ELSE 0 END), 0) as confirmed_principal,
        COALESCE(SUM(CASE WHEN status = 'CONFIRME_COMPTA' THEN fee_amount ELSE 0 END), 0) as confirmed_fees,
        COALESCE(SUM(CASE WHEN status = 'CONFIRME_COMPTA' THEN penalty_amount ELSE 0 END), 0) as confirmed_penalties,
        COALESCE(SUM(CASE WHEN status IN ('EN_ATTENTE','VERIFIE_AGENT') THEN total_paid ELSE 0 END), 0) as pending_amount,
        COUNT(CASE WHEN status IN ('EN_ATTENTE','VERIFIE_AGENT') THEN 1 END) as pending_count
      FROM ristourne_contributions
      WHERE group_id = ?
    `)
    .get(groupId) as {
      confirmed_principal: number;
      confirmed_fees: number;
      confirmed_penalties: number;
      pending_amount: number;
      pending_count: number;
    };

  const dist = db
    .prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN status IN ('VERSEE','CONFIRMEE_BENEFICIAIRE') THEN net_amount ELSE 0 END), 0) as total_distributed,
        COALESCE(SUM(CASE WHEN status = 'PROGRAMMEE' THEN net_amount ELSE 0 END), 0) as scheduled_amount
      FROM ristourne_distributions
      WHERE group_id = ?
    `)
    .get(groupId) as { total_distributed: number; scheduled_amount: number };

  const memberCount = (
    db.prepare('SELECT COUNT(*) as c FROM ristourne_members WHERE group_id = ?').get(groupId) as { c: number }
  ).c;

  const isolatedBalance = contrib.confirmed_principal - dist.total_distributed;

  return {
    memberCount,
    confirmedPrincipal: contrib.confirmed_principal,
    confirmedFees: contrib.confirmed_fees,
    confirmedPenalties: contrib.confirmed_penalties,
    pendingAmount: contrib.pending_amount,
    pendingCount: contrib.pending_count,
    totalDistributed: dist.total_distributed,
    scheduledAmount: dist.scheduled_amount,
    isolatedBalance,
  };
}

app.get('/api/ristourne/groups', requireAuth, (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const groups = cmcReq.db.prepare('SELECT * FROM ristourne_groups ORDER BY id DESC').all() as Array<Record<string, unknown>>;
  const enriched = groups.map((g) => ({
    ...g,
    stats: getIsolatedGroupStats(cmcReq.db, Number(g.id)),
  }));
  res.json({ groups: enriched });
});

app.post('/api/ristourne/groups', requireAuth, requireRoles('direction', 'comptabilite', 'agent'), (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { name, description, contributionAmount, frequency, durationMonths, managementFeePct, latePenaltyPct, startDate } =
    req.body || {};

  if (!name || !contributionAmount || Number(contributionAmount) <= 0 || !durationMonths) {
    res.status(400).json({ error: 'Nom, montant de cotisation positif et durée requis.' });
    return;
  }

  const code = genCode('RST');
  const start = startDate || new Date().toISOString().slice(0, 10);

  const tx = cmcReq.db.transaction(() => {
    const g = cmcReq.db
      .prepare(`
        INSERT INTO ristourne_groups (code, name, description, contribution_amount, frequency, duration_months, management_fee_pct, late_penalty_pct, start_date, status, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIF', ?)
      `)
      .run(
        code,
        String(name).trim(),
        String(description || '').trim(),
        Math.round(Number(contributionAmount)),
        frequency || 'MENSUELLE',
        Math.round(Number(durationMonths)),
        Number(managementFeePct ?? 2.0),
        Number(latePenaltyPct ?? 5.0),
        start,
        cmcReq.user!.uid
      );
    const gid = g.lastInsertRowid as number;
    cmcReq.db
      .prepare(`
        INSERT INTO ristourne_campaigns (group_id, title, cycle_number, start_date, end_date, status)
        VALUES (?, ?, 1, ?, date(?, '+' || ? || ' months'), 'EN_COURS')
      `)
      .run(gid, `Cycle 1 — ${String(name).trim()}`, start, start, Math.round(Number(durationMonths)));
    writeAuditLog(cmcReq.db, cmcReq.user!.uid, cmcReq.user!.email, 'RISTOURNE_GROUP_CREATE', 'ristourne_groups', gid, code);
    return gid;
  });

  const groupId = tx();
  const group = cmcReq.db.prepare('SELECT * FROM ristourne_groups WHERE id = ?').get(groupId);
  res.status(201).json({ group });
});

app.get('/api/ristourne/groups/:id/ledger', requireAuth, (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const groupId = Number(req.params.id);
  const group = cmcReq.db.prepare('SELECT * FROM ristourne_groups WHERE id = ?').get(groupId);
  if (!group) {
    res.status(404).json({ error: 'Groupe introuvable.' });
    return;
  }

  const members = cmcReq.db
    .prepare('SELECT * FROM ristourne_members WHERE group_id = ? ORDER BY payout_order ASC')
    .all(groupId);
  const campaigns = cmcReq.db
    .prepare('SELECT * FROM ristourne_campaigns WHERE group_id = ? ORDER BY cycle_number ASC')
    .all(groupId);
  const contributions = cmcReq.db
    .prepare(`
      SELECT c.*, m.full_name as member_name, m.participant_code
      FROM ristourne_contributions c
      JOIN ristourne_members m ON m.id = c.member_id
      WHERE c.group_id = ?
      ORDER BY c.id DESC
    `)
    .all(groupId);
  const distributions = cmcReq.db
    .prepare(`
      SELECT d.*, m.full_name as member_name, m.participant_code
      FROM ristourne_distributions d
      JOIN ristourne_members m ON m.id = d.member_id
      WHERE d.group_id = ?
      ORDER BY d.id DESC
    `)
    .all(groupId);
  const claims = cmcReq.db
    .prepare(`
      SELECT cl.*, m.full_name as member_name, m.participant_code
      FROM ristourne_claims cl
      JOIN ristourne_members m ON m.id = cl.member_id
      WHERE cl.group_id = ?
      ORDER BY cl.id DESC
    `)
    .all(groupId);

  res.json({
    group,
    stats: getIsolatedGroupStats(cmcReq.db, groupId),
    members,
    campaigns,
    contributions,
    distributions,
    claims,
  });
});

app.post('/api/ristourne/members', requireAuth, (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { groupId, fullName, phone, userId, payoutOrder } = req.body || {};
  const gid = Number(groupId);
  const group = cmcReq.db.prepare('SELECT id FROM ristourne_groups WHERE id = ?').get(gid);
  if (!group) {
    res.status(404).json({ error: 'Groupe introuvable.' });
    return;
  }

  // Participants can self-enroll; staff can enroll anyone
  const targetUserId =
    cmcReq.user!.role === 'participant' || cmcReq.user!.role === 'client' ? cmcReq.user!.uid : userId || null;
  const userProfile = targetUserId
    ? (cmcReq.db.prepare('SELECT full_name, phone FROM users WHERE id = ?').get(targetUserId) as
        | { full_name: string; phone: string }
        | undefined)
    : undefined;

  const nameToUse = String(fullName || userProfile?.full_name || '').trim();
  const phoneToUse = String(phone || userProfile?.phone || '').trim();
  if (!nameToUse || !phoneToUse) {
    res.status(400).json({ error: 'Nom et téléphone du participant requis.' });
    return;
  }

  const maxOrder = (
    cmcReq.db.prepare('SELECT COALESCE(MAX(payout_order), 0) as m FROM ristourne_members WHERE group_id = ?').get(gid) as {
      m: number;
    }
  ).m;
  const participantCode = genCode('MEM');

  const ins = cmcReq.db
    .prepare(`
      INSERT INTO ristourne_members (group_id, user_id, participant_code, full_name, phone, payout_order, status)
      VALUES (?, ?, ?, ?, ?, ?, 'ACTIF')
    `)
    .run(gid, targetUserId, participantCode, nameToUse, phoneToUse, Number(payoutOrder || maxOrder + 1));

  writeAuditLog(cmcReq.db, cmcReq.user!.uid, cmcReq.user!.email, 'RISTOURNE_MEMBER_ADD', 'ristourne_members', ins.lastInsertRowid, participantCode);
  res.status(201).json({ id: ins.lastInsertRowid, participantCode });
});

app.post('/api/ristourne/contributions', requireAuth, (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { groupId, memberId, periodLabel, amount, penaltyAmount, paymentMethod, transactionRef, proofNote } = req.body || {};

  const gid = Number(groupId);
  const mid = Number(memberId);
  const method = String(paymentMethod || 'MANUEL');
  const ref = String(transactionRef || '').trim().toUpperCase();

  if (!gid || !mid || !periodLabel || !ref) {
    res.status(400).json({ error: 'Groupe, participant, période et référence de transaction obligatoires.' });
    return;
  }

  const group = cmcReq.db.prepare('SELECT * FROM ristourne_groups WHERE id = ?').get(gid) as
    | { id: number; contribution_amount: number; management_fee_pct: number }
    | undefined;
  const member = cmcReq.db.prepare('SELECT * FROM ristourne_members WHERE id = ? AND group_id = ?').get(mid, gid) as
    | { id: number; user_id: number | null }
    | undefined;

  if (!group || !member) {
    res.status(404).json({ error: 'Groupe ou participant invalide.' });
    return;
  }

  // Participant may only submit for their own member record
  if (cmcReq.user!.role === 'participant' && member.user_id !== cmcReq.user!.uid) {
    res.status(403).json({ error: 'Vous ne pouvez soumettre un paiement que pour votre propre adhésion.' });
    return;
  }

  // Anti-duplicate transaction reference check
  const existing = cmcReq.db
    .prepare('SELECT id, receipt_number FROM ristourne_contributions WHERE payment_method = ? AND transaction_ref = ?')
    .get(method, ref) as { id: number; receipt_number: string } | undefined;
  if (existing) {
    res.status(409).json({
      error: `Doublon détecté : la référence ${ref} (${method}) existe déjà (Reçu ${existing.receipt_number}).`,
    });
    return;
  }

  const principal = Math.round(Number(amount || group.contribution_amount));
  const feeAmount = Math.round((principal * group.management_fee_pct) / 100);
  const penalty = Math.max(0, Math.round(Number(penaltyAmount || 0)));
  const totalPaid = principal + feeAmount + penalty;
  const receiptNumber = genCode('REC');

  try {
    // Never mark confirmed immediately: strictly EN_ATTENTE until multi-level verification
    const ins = cmcReq.db
      .prepare(`
        INSERT INTO ristourne_contributions (
          group_id, member_id, period_label, amount, fee_amount, penalty_amount, total_paid,
          payment_method, transaction_ref, proof_note, status, receipt_number
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'EN_ATTENTE', ?)
      `)
      .run(gid, mid, String(periodLabel).trim(), principal, feeAmount, penalty, totalPaid, method, ref, String(proofNote || '').trim(), receiptNumber);

    writeAuditLog(cmcReq.db, cmcReq.user!.uid, cmcReq.user!.email, 'RISTOURNE_PAYMENT_SUBMIT', 'ristourne_contributions', ins.lastInsertRowid, `${method}:${ref}`);
    res.status(201).json({ id: ins.lastInsertRowid, receiptNumber, status: 'EN_ATTENTE' });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'Doublon détecté sur la référence de transaction.' });
      return;
    }
    res.status(500).json({ error: 'Erreur lors de l’enregistrement du paiement.' });
  }
});

app.patch(
  '/api/ristourne/contributions/:id/verify',
  requireAuth,
  requireRoles('agent', 'comptabilite', 'direction'),
  (req: Request, res: Response) => {
    const cmcReq = req as CMCRequest;
    const contribId = Number(req.params.id);
    const { decision, note } = req.body || {}; // 'APPROVE' | 'REJECT'

    const contrib = cmcReq.db
      .prepare(`
        SELECT c.*, m.full_name as member_name, m.user_id as member_user_id, g.name as group_name
        FROM ristourne_contributions c
        JOIN ristourne_members m ON m.id = c.member_id
        JOIN ristourne_groups g ON g.id = c.group_id
        WHERE c.id = ?
      `)
      .get(contribId) as
      | {
          id: number;
          group_id: number;
          member_id: number;
          amount: number;
          fee_amount: number;
          penalty_amount: number;
          status: string;
          transaction_ref: string;
          receipt_number: string;
          member_name: string;
          member_user_id: number | null;
          group_name: string;
        }
      | undefined;

    if (!contrib) {
      res.status(404).json({ error: 'Cotisation introuvable.' });
      return;
    }
    if (contrib.status === 'CONFIRME_COMPTA' || contrib.status === 'REJETE') {
      res.status(400).json({ error: 'Cette cotisation est déjà clôturée.' });
      return;
    }

    if (decision === 'REJECT') {
      cmcReq.db
        .prepare("UPDATE ristourne_contributions SET status = 'REJETE', proof_note = COALESCE(proof_note, '') || ' | Rejet: ' || ? WHERE id = ?")
        .run(String(note || 'Preuve non conforme'), contribId);
      writeAuditLog(cmcReq.db, cmcReq.user!.uid, cmcReq.user!.email, 'RISTOURNE_PAYMENT_REJECT', 'ristourne_contributions', contribId);
      res.json({ status: 'REJETE' });
      return;
    }

    // Two-level validation workflow
    const role = cmcReq.user!.role;
    if (contrib.status === 'EN_ATTENTE') {
      if (role === 'agent' || role === 'direction') {
        cmcReq.db
          .prepare("UPDATE ristourne_contributions SET status = 'VERIFIE_AGENT', verified_by_l1 = ? WHERE id = ?")
          .run(cmcReq.user!.uid, contribId);
        writeAuditLog(cmcReq.db, cmcReq.user!.uid, cmcReq.user!.email, 'RISTOURNE_VERIFY_L1', 'ristourne_contributions', contribId);
        res.json({ status: 'VERIFIE_AGENT' });
        return;
      }
      if (role === 'comptabilite') {
        res.status(400).json({ error: 'Validation niveau 1 (Agent / Direction) requise avant rapprochement comptable.' });
        return;
      }
    }

    if (contrib.status === 'VERIFIE_AGENT') {
      if (role !== 'comptabilite' && role !== 'direction') {
        res.status(403).json({ error: 'Validation finale réservée à la Comptabilité ou Direction Générale.' });
        return;
      }

      const tx = cmcReq.db.transaction(() => {
        cmcReq.db
          .prepare("UPDATE ristourne_contributions SET status = 'CONFIRME_COMPTA', verified_by_l2 = ?, confirmed_at = datetime('now') WHERE id = ?")
          .run(cmcReq.user!.uid, contribId);

        // Post strictly isolated analytical accounting entries for THIS group only
        cmcReq.db
          .prepare(`
            INSERT INTO accounting_entries (entry_code, department_code, ristourne_group_id, entry_type, amount, description, reference_code, reconciled, created_by)
            VALUES (?, 'RISTOURNE', ?, 'COTISATION', ?, ?, ?, 1, ?)
          `)
          .run(
            genCode('CPT'),
            contrib.group_id,
            contrib.amount,
            `Cotisation ${contrib.member_name} — ${contrib.group_name}`,
            contrib.transaction_ref,
            cmcReq.user!.uid
          );

        if (contrib.fee_amount + contrib.penalty_amount > 0) {
          cmcReq.db
            .prepare(`
              INSERT INTO accounting_entries (entry_code, department_code, ristourne_group_id, entry_type, amount, description, reference_code, reconciled, created_by)
              VALUES (?, 'RISTOURNE', ?, 'FRAIS_GESTION', ?, ?, ?, 1, ?)
            `)
            .run(
              genCode('CPT'),
              contrib.group_id,
              contrib.fee_amount + contrib.penalty_amount,
              `Frais/Pénalités ${contrib.member_name} — ${contrib.group_name}`,
              contrib.transaction_ref,
              cmcReq.user!.uid
            );
        }

        if (contrib.member_user_id) {
          cmcReq.db
            .prepare(`
              INSERT INTO notifications (user_id, title, message, channel)
              VALUES (?, 'Cotisation confirmée', ?, 'APP')
            `)
            .run(
              contrib.member_user_id,
              `Votre paiement ${contrib.receipt_number} (${contrib.amount.toLocaleString('fr-FR')} FCFA) a été validé par la comptabilité.`
            );
        }

        writeAuditLog(cmcReq.db, cmcReq.user!.uid, cmcReq.user!.email, 'RISTOURNE_CONFIRM_L2', 'ristourne_contributions', contribId, contrib.receipt_number);
      });

      tx();
      res.json({ status: 'CONFIRME_COMPTA' });
      return;
    }

    res.status(400).json({ error: 'Transition de statut non autorisée.' });
  }
);

app.post(
  '/api/ristourne/distributions',
  requireAuth,
  requireRoles('comptabilite', 'direction'),
  (req: Request, res: Response) => {
    const cmcReq = req as CMCRequest;
    const { groupId, memberId, cycleLabel, grossAmount, feeRetained, scheduledDate, markPaid } = req.body || {};
    const gid = Number(groupId);
    const mid = Number(memberId);
    const gross = Math.round(Number(grossAmount));
    const fee = Math.max(0, Math.round(Number(feeRetained || 0)));
    const net = gross - fee;

    if (!gid || !mid || !cycleLabel || net <= 0) {
      res.status(400).json({ error: 'Paramètres de distribution invalides.' });
      return;
    }

    const stats = getIsolatedGroupStats(cmcReq.db, gid);
    if (markPaid && net > stats.isolatedBalance) {
      res.status(400).json({
        error: `Solde isolé insuffisant dans ce groupe (${stats.isolatedBalance.toLocaleString('fr-FR')} FCFA disponibles). Aucun transfert inter-groupes autorisé.`,
      });
      return;
    }

    const receiptNumber = genCode('DIST');
    const status = markPaid ? 'VERSEE' : 'PROGRAMMEE';

    const tx = cmcReq.db.transaction(() => {
      const ins = cmcReq.db
        .prepare(`
          INSERT INTO ristourne_distributions (group_id, member_id, cycle_label, gross_amount, fee_retained, net_amount, scheduled_date, status, receipt_number)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(gid, mid, String(cycleLabel).trim(), gross, fee, net, scheduledDate || new Date().toISOString().slice(0, 10), status, receiptNumber);

      if (markPaid) {
        cmcReq.db
          .prepare(`
            INSERT INTO accounting_entries (entry_code, department_code, ristourne_group_id, entry_type, amount, description, reference_code, reconciled, created_by)
            VALUES (?, 'RISTOURNE', ?, 'DISTRIBUTION', ?, ?, ?, 1, ?)
          `)
          .run(genCode('CPT'), gid, net, `Distribution ${cycleLabel}`, receiptNumber, cmcReq.user!.uid);
      }
      writeAuditLog(cmcReq.db, cmcReq.user!.uid, cmcReq.user!.email, 'RISTOURNE_DISTRIBUTION', 'ristourne_distributions', ins.lastInsertRowid, receiptNumber);
      return ins.lastInsertRowid;
    });

    const id = tx();
    res.status(201).json({ id, receiptNumber, status });
  }
);

app.patch('/api/ristourne/distributions/:id/confirm', requireAuth, (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const distId = Number(req.params.id);
  const { action } = req.body || {}; // 'PAY' | 'BENEFICIARY_CONFIRM'

  const dist = cmcReq.db
    .prepare(`
      SELECT d.*, m.user_id as member_user_id
      FROM ristourne_distributions d
      JOIN ristourne_members m ON m.id = d.member_id
      WHERE d.id = ?
    `)
    .get(distId) as { id: number; group_id: number; net_amount: number; cycle_label: string; receipt_number: string; status: string; member_user_id: number | null } | undefined;

  if (!dist) {
    res.status(404).json({ error: 'Distribution introuvable.' });
    return;
  }

  if (action === 'PAY' && (cmcReq.user!.role === 'comptabilite' || cmcReq.user!.role === 'direction')) {
    const stats = getIsolatedGroupStats(cmcReq.db, dist.group_id);
    if (dist.net_amount > stats.isolatedBalance) {
      res.status(400).json({ error: 'Solde isolé du groupe insuffisant pour décaisser cette distribution.' });
      return;
    }
    const tx = cmcReq.db.transaction(() => {
      cmcReq.db.prepare("UPDATE ristourne_distributions SET status = 'VERSEE' WHERE id = ?").run(distId);
      cmcReq.db
        .prepare(`
          INSERT INTO accounting_entries (entry_code, department_code, ristourne_group_id, entry_type, amount, description, reference_code, reconciled, created_by)
          VALUES (?, 'RISTOURNE', ?, 'DISTRIBUTION', ?, ?, ?, 1, ?)
        `)
        .run(genCode('CPT'), dist.group_id, dist.net_amount, `Versement ${dist.cycle_label}`, dist.receipt_number, cmcReq.user!.uid);
    });
    tx();
    res.json({ status: 'VERSEE' });
    return;
  }

  if (action === 'BENEFICIARY_CONFIRM') {
    if (cmcReq.user!.role !== 'direction' && dist.member_user_id !== cmcReq.user!.uid) {
      res.status(403).json({ error: 'Seul le bénéficiaire ou la Direction peut confirmer la réception.' });
      return;
    }
    cmcReq.db
      .prepare("UPDATE ristourne_distributions SET status = 'CONFIRMEE_BENEFICIAIRE', beneficiary_confirmed_at = datetime('now') WHERE id = ?")
      .run(distId);
    writeAuditLog(cmcReq.db, cmcReq.user!.uid, cmcReq.user!.email, 'RISTOURNE_RECEIPT_CONFIRMED', 'ristourne_distributions', distId);
    res.json({ status: 'CONFIRMEE_BENEFICIAIRE' });
    return;
  }

  res.status(400).json({ error: 'Action invalide.' });
});

app.post('/api/ristourne/claims', requireAuth, (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { groupId, memberId, subject, message } = req.body || {};
  if (!groupId || !memberId || !subject || !message) {
    res.status(400).json({ error: 'Objet et message requis.' });
    return;
  }
  const ins = cmcReq.db
    .prepare('INSERT INTO ristourne_claims (group_id, member_id, subject, message) VALUES (?, ?, ?, ?)')
    .run(Number(groupId), Number(memberId), String(subject).trim(), String(message).trim());
  res.status(201).json({ id: ins.lastInsertRowid });
});

app.patch('/api/ristourne/claims/:id', requireAuth, requireRoles('direction', 'comptabilite', 'agent'), (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { status, resolutionNote } = req.body || {};
  cmcReq.db
    .prepare('UPDATE ristourne_claims SET status = ?, resolution_note = ? WHERE id = ?')
    .run(String(status || 'RESOLUE'), String(resolutionNote || ''), Number(req.params.id));
  res.json({ ok: true });
});

app.get('/api/ristourne/my-space', requireAuth, (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const memberships = cmcReq.db
    .prepare(`
      SELECT m.*, g.name as group_name, g.code as group_code, g.contribution_amount, g.frequency, g.management_fee_pct
      FROM ristourne_members m
      JOIN ristourne_groups g ON g.id = m.group_id
      WHERE m.user_id = ?
      ORDER BY m.id DESC
    `)
    .all(cmcReq.user!.uid) as Array<Record<string, unknown>>;

  const memberIds = memberships.map((m) => Number(m.id));
  let contributions: unknown[] = [];
  let distributions: unknown[] = [];
  let claims: unknown[] = [];

  if (memberIds.length > 0) {
    const placeholders = memberIds.map(() => '?').join(',');
    contributions = cmcReq.db
      .prepare(`
        SELECT c.*, g.name as group_name, m.participant_code
        FROM ristourne_contributions c
        JOIN ristourne_groups g ON g.id = c.group_id
        JOIN ristourne_members m ON m.id = c.member_id
        WHERE c.member_id IN (${placeholders})
        ORDER BY c.id DESC
      `)
      .all(...memberIds);

    distributions = cmcReq.db
      .prepare(`
        SELECT d.*, g.name as group_name, m.participant_code
        FROM ristourne_distributions d
        JOIN ristourne_groups g ON g.id = d.group_id
        JOIN ristourne_members m ON m.id = d.member_id
        WHERE d.member_id IN (${placeholders})
        ORDER BY d.id DESC
      `)
      .all(...memberIds);

    claims = cmcReq.db
      .prepare(`
        SELECT cl.*, g.name as group_name
        FROM ristourne_claims cl
        JOIN ristourne_groups g ON g.id = cl.group_id
        WHERE cl.member_id IN (${placeholders})
        ORDER BY cl.id DESC
      `)
      .all(...memberIds);
  }

  res.json({ memberships, contributions, distributions, claims });
});

// ==========================================
// 4. CRM & CLOSING COMMERCIAL (8 STAGES)
// ==========================================

app.get('/api/crm/overview', requireAuth, requireRoles('agent', 'direction', 'comptabilite'), (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const isAgentOnly = cmcReq.user!.role === 'agent';

  const leads = isAgentOnly
    ? cmcReq.db
        .prepare(`
          SELECT l.*, u.full_name as agent_name
          FROM crm_leads l
          LEFT JOIN users u ON u.id = l.assigned_agent_id
          WHERE l.assigned_agent_id = ? OR l.assigned_agent_id IS NULL
          ORDER BY l.updated_at DESC
        `)
        .all(cmcReq.user!.uid)
    : cmcReq.db
        .prepare(`
          SELECT l.*, u.full_name as agent_name
          FROM crm_leads l
          LEFT JOIN users u ON u.id = l.assigned_agent_id
          ORDER BY l.updated_at DESC
        `)
        .all();

  const activities = isAgentOnly
    ? cmcReq.db
        .prepare(`
          SELECT a.*, l.full_name as lead_name, l.lead_code
          FROM crm_activities a
          JOIN crm_leads l ON l.id = a.lead_id
          WHERE a.agent_id = ? OR l.assigned_agent_id = ?
          ORDER BY a.id DESC LIMIT 40
        `)
        .all(cmcReq.user!.uid, cmcReq.user!.uid)
    : cmcReq.db
        .prepare(`
          SELECT a.*, l.full_name as lead_name, l.lead_code
          FROM crm_activities a
          JOIN crm_leads l ON l.id = a.lead_id
          ORDER BY a.id DESC LIMIT 60
        `)
        .all();

  const contracts = isAgentOnly
    ? cmcReq.db
        .prepare('SELECT * FROM crm_contracts WHERE agent_id = ? ORDER BY id DESC')
        .all(cmcReq.user!.uid)
    : cmcReq.db
        .prepare(`
          SELECT c.*, u.full_name as agent_name
          FROM crm_contracts c
          LEFT JOIN users u ON u.id = c.agent_id
          ORDER BY c.id DESC
        `)
        .all();

  const agents = cmcReq.db
    .prepare("SELECT id, cmc_code, full_name, email FROM users WHERE role IN ('agent','direction') AND active = 1")
    .all();

  res.json({ stages: VALID_STAGES, leads, activities, contracts, agents });
});

app.post('/api/crm/leads', requireAuth, requireRoles('agent', 'direction'), (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { fullName, company, phone, email, departmentCode, estimatedValue, commissionRate, assignedAgentId, nextFollowupAt, source, notes } =
    req.body || {};

  if (!fullName || !phone || !departmentCode) {
    res.status(400).json({ error: 'Nom, téléphone et département cible requis.' });
    return;
  }

  const leadCode = genCode('CRM');
  const agentId = assignedAgentId || cmcReq.user!.uid;

  const ins = cmcReq.db
    .prepare(`
      INSERT INTO crm_leads (lead_code, full_name, company, phone, email, department_code, stage, estimated_value, commission_rate, assigned_agent_id, next_followup_at, source, notes)
      VALUES (?, ?, ?, ?, ?, ?, 'Nouveau prospect', ?, ?, ?, ?, ?, ?)
    `)
    .run(
      leadCode,
      String(fullName).trim(),
      String(company || '').trim(),
      String(phone).trim(),
      String(email || '').trim(),
      String(departmentCode),
      Math.max(0, Math.round(Number(estimatedValue || 0))),
      Number(commissionRate ?? 10),
      agentId,
      nextFollowupAt || null,
      String(source || 'Prospection directe').trim(),
      String(notes || '').trim()
    );

  writeAuditLog(cmcReq.db, cmcReq.user!.uid, cmcReq.user!.email, 'CRM_LEAD_CREATE', 'crm_leads', ins.lastInsertRowid, leadCode);
  res.status(201).json({ id: ins.lastInsertRowid, leadCode });
});

app.patch('/api/crm/leads/:id/stage', requireAuth, requireRoles('agent', 'direction'), (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const leadId = Number(req.params.id);
  const { stage, estimatedValue, assignedAgentId, nextFollowupAt } = req.body || {};

  if (!VALID_STAGES.includes(stage)) {
    res.status(400).json({ error: 'Étape du pipeline invalide.' });
    return;
  }

  const lead = cmcReq.db.prepare('SELECT * FROM crm_leads WHERE id = ?').get(leadId) as
    | {
        id: number;
        full_name: string;
        company: string;
        department_code: string;
        estimated_value: number;
        commission_rate: number;
        assigned_agent_id: number | null;
      }
    | undefined;

  if (!lead) {
    res.status(404).json({ error: 'Prospect introuvable.' });
    return;
  }

  const newVal = estimatedValue !== undefined ? Math.max(0, Math.round(Number(estimatedValue))) : lead.estimated_value;
  const newAgent = assignedAgentId !== undefined ? assignedAgentId : lead.assigned_agent_id;

  const tx = cmcReq.db.transaction(() => {
    cmcReq.db
      .prepare(`
        UPDATE crm_leads
        SET stage = ?, estimated_value = ?, assigned_agent_id = ?, next_followup_at = COALESCE(?, next_followup_at), updated_at = datetime('now')
        WHERE id = ?
      `)
      .run(stage, newVal, newAgent, nextFollowupAt || null, leadId);

    cmcReq.db
      .prepare(`
        INSERT INTO crm_activities (lead_id, agent_id, activity_type, summary)
        VALUES (?, ?, 'NOTE', ?)
      `)
      .run(leadId, cmcReq.user!.uid, `Passage à l'étape : ${stage}`);

    // If Contrat conclu -> automatically generate contract & commission if not yet created
    if (stage === 'Contrat conclu') {
      const existingContract = cmcReq.db.prepare('SELECT id FROM crm_contracts WHERE lead_id = ?').get(leadId);
      if (!existingContract) {
        const commAmt = Math.round((newVal * lead.commission_rate) / 100);
        const clientLabel = lead.company ? `${lead.full_name} (${lead.company})` : lead.full_name;
        cmcReq.db
          .prepare(`
            INSERT INTO crm_contracts (contract_code, lead_id, agent_id, department_code, client_name, contract_value, commission_rate, commission_amount, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIF')
          `)
          .run(genCode('CTR'), leadId, newAgent || cmcReq.user!.uid, lead.department_code, clientLabel, newVal, lead.commission_rate, commAmt);
      }
    }

    writeAuditLog(cmcReq.db, cmcReq.user!.uid, cmcReq.user!.email, 'CRM_STAGE_CHANGE', 'crm_leads', leadId, stage);
  });

  tx();
  res.json({ ok: true, stage });
});

app.post('/api/crm/activities', requireAuth, requireRoles('agent', 'direction'), (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { leadId, activityType, summary, scheduledAt } = req.body || {};
  if (!leadId || !summary) {
    res.status(400).json({ error: 'Prospect et résumé requis.' });
    return;
  }
  const ins = cmcReq.db
    .prepare(`
      INSERT INTO crm_activities (lead_id, agent_id, activity_type, summary, scheduled_at)
      VALUES (?, ?, ?, ?, ?)
    `)
    .run(Number(leadId), cmcReq.user!.uid, activityType || 'APPEL', String(summary).trim(), scheduledAt || null);
  res.status(201).json({ id: ins.lastInsertRowid });
});

app.patch('/api/crm/contracts/:id/pay', requireAuth, requireRoles('comptabilite', 'direction'), (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const contractId = Number(req.params.id);
  const contract = cmcReq.db.prepare('SELECT * FROM crm_contracts WHERE id = ?').get(contractId) as
    | { id: number; contract_code: string; department_code: string; client_name: string; commission_amount: number; status: string }
    | undefined;
  if (!contract) {
    res.status(404).json({ error: 'Contrat introuvable.' });
    return;
  }
  if (contract.status === 'PAYE') {
    res.status(400).json({ error: 'Commission déjà réglée.' });
    return;
  }

  const tx = cmcReq.db.transaction(() => {
    cmcReq.db.prepare("UPDATE crm_contracts SET status = 'PAYE' WHERE id = ?").run(contractId);
    cmcReq.db
      .prepare(`
        INSERT INTO accounting_entries (entry_code, department_code, entry_type, amount, description, reference_code, reconciled, created_by)
        VALUES (?, ?, 'COMMISSION', ?, ?, ?, 1, ?)
      `)
      .run(
        genCode('CPT'),
        contract.department_code,
        contract.commission_amount,
        `Commission closing — ${contract.client_name}`,
        contract.contract_code,
        cmcReq.user!.uid
      );
    writeAuditLog(cmcReq.db, cmcReq.user!.uid, cmcReq.user!.email, 'COMMISSION_PAID', 'crm_contracts', contractId, contract.contract_code);
  });
  tx();
  res.json({ status: 'PAYE' });
});

// ==========================================
// 5. ACADEMY & E-LEARNING API
// ==========================================

app.get('/api/academy/courses/:id', (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const courseId = Number(req.params.id);
  const course = cmcReq.db.prepare('SELECT * FROM courses WHERE id = ?').get(courseId);
  if (!course) {
    res.status(404).json({ error: 'Formation introuvable.' });
    return;
  }
  const modules = cmcReq.db
    .prepare('SELECT * FROM course_modules WHERE course_id = ? ORDER BY order_index ASC')
    .all(courseId);
  res.json({ course, modules });
});

app.get('/api/academy/my-space', requireAuth, (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const enrollments = cmcReq.db
    .prepare(`
      SELECT e.*, c.title as course_title, c.code as course_code, c.category, c.instructor_name, c.price_fcfa
      FROM enrollments e
      JOIN courses c ON c.id = e.course_id
      WHERE e.user_id = ?
      ORDER BY e.id DESC
    `)
    .all(cmcReq.user!.uid);

  const allEnrollments =
    cmcReq.user!.role === 'formateur' || cmcReq.user!.role === 'direction' || cmcReq.user!.role === 'comptabilite'
      ? cmcReq.db
          .prepare(`
            SELECT e.*, c.title as course_title, c.code as course_code, c.price_fcfa
            FROM enrollments e
            JOIN courses c ON c.id = e.course_id
            ORDER BY e.id DESC
          `)
          .all()
      : [];

  res.json({ enrollments, allEnrollments });
});

app.post('/api/academy/courses', requireAuth, requireRoles('formateur', 'direction'), (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { title, category, priceFcfa, durationHours, level, summary, moduleTitle, lessonContent, pdfTitle, exercisePrompt } =
    req.body || {};
  if (!title || !category || !summary) {
    res.status(400).json({ error: 'Titre, catégorie et description requis.' });
    return;
  }
  const userRow = cmcReq.db.prepare('SELECT full_name FROM users WHERE id = ?').get(cmcReq.user!.uid) as { full_name: string };
  const code = genCode('ACA');

  const tx = cmcReq.db.transaction(() => {
    const ins = cmcReq.db
      .prepare(`
        INSERT INTO courses (code, title, category, instructor_id, instructor_name, price_fcfa, duration_hours, level, summary)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        code,
        String(title).trim(),
        String(category),
        cmcReq.user!.uid,
        userRow.full_name,
        Math.max(0, Math.round(Number(priceFcfa || 0))),
        Math.max(1, Math.round(Number(durationHours || 10))),
        String(level || 'Professionnel'),
        String(summary).trim()
      );
    const cid = ins.lastInsertRowid as number;
    cmcReq.db
      .prepare(`
        INSERT INTO course_modules (course_id, order_index, title, lesson_content, pdf_title, pdf_summary, exercise_prompt, quiz_json)
        VALUES (?, 1, ?, ?, ?, 'Support pédagogique officiel CMC', ?, ?)
      `)
      .run(
        cid,
        String(moduleTitle || 'Module 1 : Fondamentaux'),
        String(lessonContent || summary),
        String(pdfTitle || `${code}_Support_Module_1.pdf`),
        String(exercisePrompt || 'Étude de cas pratique à soumettre au formateur.'),
        JSON.stringify([
          { q: 'Ce module fait-il partie du référentiel CMC ?', options: ['Oui, validé par l’Académie CMC', 'Non'], answer: 0 },
        ])
      );
    return cid;
  });

  const id = tx();
  res.status(201).json({ id, code });
});

app.post('/api/academy/enroll', requireAuth, (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { courseId, paymentMethod, transactionRef } = req.body || {};
  const cid = Number(courseId);
  const course = cmcReq.db.prepare('SELECT * FROM courses WHERE id = ?').get(cid) as
    | { id: number; price_fcfa: number; title: string }
    | undefined;
  if (!course) {
    res.status(404).json({ error: 'Formation introuvable.' });
    return;
  }

  const existing = cmcReq.db
    .prepare('SELECT id FROM enrollments WHERE course_id = ? AND user_id = ?')
    .get(cid, cmcReq.user!.uid);
  if (existing) {
    res.status(409).json({ error: 'Vous êtes déjà inscrit à cette formation.' });
    return;
  }

  const user = cmcReq.db.prepare('SELECT full_name, email FROM users WHERE id = ?').get(cmcReq.user!.uid) as {
    full_name: string;
    email: string;
  };
  const ref = String(transactionRef || '').trim().toUpperCase();
  if (course.price_fcfa > 0 && !ref) {
    res.status(400).json({ error: 'Référence de paiement requise pour les formations payantes.' });
    return;
  }

  const paymentStatus = course.price_fcfa === 0 ? 'CONFIRME' : 'EN_ATTENTE';
  const ins = cmcReq.db
    .prepare(`
      INSERT INTO enrollments (course_id, user_id, student_name, student_email, payment_status, payment_method, transaction_ref)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(cid, cmcReq.user!.uid, user.full_name, user.email, paymentStatus, String(paymentMethod || 'MANUEL'), ref);

  writeAuditLog(cmcReq.db, cmcReq.user!.uid, cmcReq.user!.email, 'COURSE_ENROLL', 'enrollments', ins.lastInsertRowid, course.title);
  res.status(201).json({ id: ins.lastInsertRowid, paymentStatus });
});

app.patch('/api/academy/enrollments/:id/confirm', requireAuth, requireRoles('comptabilite', 'direction'), (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const enrId = Number(req.params.id);
  const enr = cmcReq.db
    .prepare(`
      SELECT e.*, c.title as course_title, c.price_fcfa
      FROM enrollments e
      JOIN courses c ON c.id = e.course_id
      WHERE e.id = ?
    `)
    .get(enrId) as { id: number; student_name: string; course_title: string; price_fcfa: number; transaction_ref: string; payment_status: string } | undefined;

  if (!enr) {
    res.status(404).json({ error: 'Inscription introuvable.' });
    return;
  }
  if (enr.payment_status === 'CONFIRME') {
    res.json({ paymentStatus: 'CONFIRME' });
    return;
  }

  const tx = cmcReq.db.transaction(() => {
    cmcReq.db.prepare("UPDATE enrollments SET payment_status = 'CONFIRME' WHERE id = ?").run(enrId);
    if (enr.price_fcfa > 0) {
      cmcReq.db
        .prepare(`
          INSERT INTO accounting_entries (entry_code, department_code, entry_type, amount, description, reference_code, reconciled, created_by)
          VALUES (?, 'FORMATION_ACADEMIE', 'RECETTE', ?, ?, ?, 1, ?)
        `)
        .run(genCode('CPT'), enr.price_fcfa, `Formation ${enr.course_title} — ${enr.student_name}`, enr.transaction_ref, cmcReq.user!.uid);
    }
  });
  tx();
  res.json({ paymentStatus: 'CONFIRME' });
});

app.post('/api/academy/enrollments/:id/complete-module', requireAuth, (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const enrId = Number(req.params.id);
  const { moduleId, quizAnswers } = req.body || {};

  const enr = cmcReq.db.prepare('SELECT * FROM enrollments WHERE id = ?').get(enrId) as
    | { id: number; course_id: number; user_id: number; completed_modules_json: string; payment_status: string }
    | undefined;

  if (!enr || (enr.user_id !== cmcReq.user!.uid && cmcReq.user!.role !== 'direction')) {
    res.status(403).json({ error: 'Accès non autorisé à cette inscription.' });
    return;
  }
  if (enr.payment_status !== 'CONFIRME') {
    res.status(400).json({ error: 'Le paiement de cette formation doit être confirmé par la comptabilité avant validation.' });
    return;
  }

  const modules = cmcReq.db
    .prepare('SELECT id, quiz_json FROM course_modules WHERE course_id = ? ORDER BY order_index ASC')
    .all(enr.course_id) as Array<{ id: number; quiz_json: string }>;

  const mod = modules.find((m) => m.id === Number(moduleId));
  if (!mod) {
    res.status(404).json({ error: 'Module introuvable.' });
    return;
  }

  let score = 100;
  try {
    const questions = JSON.parse(mod.quiz_json) as Array<{ answer: number }>;
    if (questions.length > 0 && Array.isArray(quizAnswers)) {
      let correct = 0;
      questions.forEach((q, idx) => {
        if (Number(quizAnswers[idx]) === Number(q.answer)) correct++;
      });
      score = Math.round((correct / questions.length) * 100);
    }
  } catch {
    score = 100;
  }

  const completed = new Set<number>(JSON.parse(enr.completed_modules_json || '[]') as number[]);
  completed.add(Number(moduleId));
  const completedList = Array.from(completed);
  const progressPct = modules.length > 0 ? Math.min(100, Math.round((completedList.length / modules.length) * 100)) : 100;
  const certCode = progressPct === 100 && score >= 60 ? genCode('CERT-CMC') : null;

  cmcReq.db
    .prepare(`
      UPDATE enrollments
      SET completed_modules_json = ?, progress_pct = ?, quiz_score = ?,
          certificate_code = COALESCE(certificate_code, ?),
          completed_at = CASE WHEN ? = 100 THEN datetime('now') ELSE completed_at END
      WHERE id = ?
    `)
    .run(JSON.stringify(completedList), progressPct, score, certCode, progressPct, enrId);

  res.json({ progressPct, quizScore: score, certificateCode: certCode });
});

// ==========================================
// 6. CLIENT SPACE, SERVICES & ACCOUNTING
// ==========================================

app.get('/api/services/requests', requireAuth, (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const isStaff = ['direction', 'comptabilite', 'agent'].includes(cmcReq.user!.role);
  const requests = isStaff
    ? cmcReq.db.prepare('SELECT * FROM service_requests ORDER BY id DESC').all()
    : cmcReq.db.prepare('SELECT * FROM service_requests WHERE user_id = ? ORDER BY id DESC').all(cmcReq.user!.uid);
  res.json({ requests });
});

app.patch('/api/services/requests/:id', requireAuth, requireRoles('direction', 'comptabilite', 'agent'), (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { status, quoteAmount } = req.body || {};
  cmcReq.db
    .prepare('UPDATE service_requests SET status = ?, quote_amount = COALESCE(?, quote_amount) WHERE id = ?')
    .run(String(status || 'ETUDE'), quoteAmount !== undefined ? Math.round(Number(quoteAmount)) : null, Number(req.params.id));
  res.json({ ok: true });
});

app.get('/api/accounting/overview', requireAuth, requireRoles('comptabilite', 'direction'), (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const entries = cmcReq.db
    .prepare(`
      SELECT a.*, g.name as ristourne_group_name
      FROM accounting_entries a
      LEFT JOIN ristourne_groups g ON g.id = a.ristourne_group_id
      ORDER BY a.entry_date DESC, a.id DESC
    `)
    .all();

  const departmentBreakdown = cmcReq.db
    .prepare(`
      SELECT
        d.code,
        d.name,
        COALESCE(SUM(CASE WHEN a.entry_type IN ('RECETTE','COTISATION','FRAIS_GESTION') THEN a.amount ELSE 0 END), 0) as total_in,
        COALESCE(SUM(CASE WHEN a.entry_type IN ('DEPENSE','COMMISSION','DISTRIBUTION') THEN a.amount ELSE 0 END), 0) as total_out
      FROM departments d
      LEFT JOIN accounting_entries a ON a.department_code = d.code
      GROUP BY d.code, d.name
      ORDER BY d.name ASC
    `)
    .all();

  const groups = cmcReq.db.prepare('SELECT id, code, name FROM ristourne_groups ORDER BY id DESC').all() as Array<{
    id: number;
    code: string;
    name: string;
  }>;
  const ristourneIsolation = groups.map((g) => ({
    ...g,
    ...getIsolatedGroupStats(cmcReq.db, g.id),
  }));

  res.json({ entries, departmentBreakdown, ristourneIsolation });
});

app.post('/api/accounting/entries', requireAuth, requireRoles('comptabilite', 'direction'), (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { entryDate, departmentCode, ristourneGroupId, entryType, amount, description, referenceCode } = req.body || {};
  if (!departmentCode || !entryType || !amount || Number(amount) <= 0 || !description) {
    res.status(400).json({ error: 'Département, type, montant positif et libellé requis.' });
    return;
  }
  const code = genCode('CPT');
  const ins = cmcReq.db
    .prepare(`
      INSERT INTO accounting_entries (entry_code, entry_date, department_code, ristourne_group_id, entry_type, amount, description, reference_code, reconciled, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `)
    .run(
      code,
      entryDate || new Date().toISOString().slice(0, 10),
      String(departmentCode),
      ristourneGroupId ? Number(ristourneGroupId) : null,
      String(entryType),
      Math.round(Number(amount)),
      String(description).trim(),
      String(referenceCode || '').trim(),
      cmcReq.user!.uid
    );
  writeAuditLog(cmcReq.db, cmcReq.user!.uid, cmcReq.user!.email, 'ACCOUNTING_ENTRY', 'accounting_entries', ins.lastInsertRowid, code);
  res.status(201).json({ id: ins.lastInsertRowid, entryCode: code });
});

app.patch('/api/accounting/entries/:id/reconcile', requireAuth, requireRoles('comptabilite', 'direction'), (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const id = Number(req.params.id);
  cmcReq.db.prepare('UPDATE accounting_entries SET reconciled = CASE WHEN reconciled = 1 THEN 0 ELSE 1 END WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ==========================================
// 7. DIRECTION GENERALE ADMIN & GATEWAYS
// ==========================================

app.get('/api/direction/overview', requireAuth, requireRoles('direction'), (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const users = cmcReq.db
    .prepare('SELECT id, cmc_code, full_name, email, phone, role, active, created_at FROM users ORDER BY id DESC')
    .all();
  const auditLogs = cmcReq.db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 80').all();
  const jobApplications = cmcReq.db
    .prepare(`
      SELECT ja.*, jo.title as offer_title
      FROM job_applications ja
      LEFT JOIN job_offers jo ON jo.id = ja.offer_id
      ORDER BY ja.id DESC
    `)
    .all();

  const gateways = {
    mtnMomoConfigured: Boolean(process.env.MTN_MOMO_API_KEY?.trim() && process.env.MTN_MOMO_SUBSCRIPTION_KEY?.trim()),
    airtelMoneyConfigured: Boolean(process.env.AIRTEL_MONEY_CLIENT_ID?.trim() && process.env.AIRTEL_MONEY_CLIENT_SECRET?.trim()),
    whatsappCloudConfigured: Boolean(process.env.WHATSAPP_CLOUD_TOKEN?.trim()),
    smsGatewayConfigured: Boolean(process.env.SMS_GATEWAY_API_KEY?.trim()),
    whatsappBusinessDirect: '+242053120342',
  };

  const siteSettings = cmcReq.db
    .prepare('SELECT institution_name, site_slug, custom_domain, whatsapp_business FROM site_settings WHERE id = 1')
    .get();

  res.json({ users, auditLogs, jobApplications, gateways, siteSettings });
});

app.patch('/api/direction/site-settings', requireAuth, requireRoles('direction'), (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { institutionName, siteSlug, customDomain } = req.body || {};
  const cleanName = String(institutionName || 'Caisse Mutuelle Conseil').trim();
  const cleanSlug = String(siteSlug || cleanName)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'caisse-mutuelle-conseil';

  let cleanDomain = String(customDomain || '').trim().replace(/\/+$/, '');
  if (cleanDomain && !cleanDomain.startsWith('https://') && !cleanDomain.startsWith('http://')) {
    res.status(400).json({ error: 'Le domaine personnalisé doit commencer par https:// ou http://.' });
    return;
  }

  cmcReq.db
    .prepare(`
      UPDATE site_settings
      SET institution_name = ?, site_slug = ?, custom_domain = ?, updated_at = datetime('now')
      WHERE id = 1
    `)
    .run(cleanName, cleanSlug, cleanDomain);

  writeAuditLog(cmcReq.db, cmcReq.user!.uid, cmcReq.user!.email, 'SITE_SETTINGS_UPDATE', 'site_settings', 1, `${cleanSlug}`);
  const updated = cmcReq.db
    .prepare('SELECT institution_name, site_slug, custom_domain, whatsapp_business FROM site_settings WHERE id = 1')
    .get();
  res.json({ siteSettings: updated });
});

app.post('/api/direction/users', requireAuth, requireRoles('direction'), (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { fullName, email, phone, role, password } = req.body || {};
  if (!fullName || !email || !role || !password || String(password).length < 6) {
    res.status(400).json({ error: 'Informations utilisateur et mot de passe (6 car. min.) requis.' });
    return;
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const cmcCode = genCode('CMC-USR');
  try {
    const ins = cmcReq.db
      .prepare(`
        INSERT INTO users (cmc_code, full_name, email, phone, role, password_hash, consent_accepted, consent_at)
        VALUES (?, ?, ?, ?, ?, ?, 1, datetime('now'))
      `)
      .run(cmcCode, String(fullName).trim(), normalizedEmail, String(phone || '').trim(), String(role), hashPassword(String(password)));
    writeAuditLog(cmcReq.db, cmcReq.user!.uid, cmcReq.user!.email, 'ADMIN_USER_CREATE', 'users', ins.lastInsertRowid, `${role}:${normalizedEmail}`);
    res.status(201).json({ id: ins.lastInsertRowid, cmcCode });
  } catch {
    res.status(409).json({ error: 'Email déjà enregistré.' });
  }
});

app.patch('/api/direction/users/:id/toggle', requireAuth, requireRoles('direction'), (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const targetId = Number(req.params.id);
  if (targetId === cmcReq.user!.uid) {
    res.status(400).json({ error: 'Vous ne pouvez pas désactiver votre propre session Direction.' });
    return;
  }
  cmcReq.db.prepare('UPDATE users SET active = CASE WHEN active = 1 THEN 0 ELSE 1 END WHERE id = ?').run(targetId);
  res.json({ ok: true });
});

app.post('/api/direction/content', requireAuth, requireRoles('direction'), (req: Request, res: Response) => {
  const cmcReq = req as CMCRequest;
  const { type, data } = req.body || {};
  if (type === 'partner') {
    cmcReq.db
      .prepare('INSERT INTO partners (name, sector, city, partnership_scope) VALUES (?, ?, ?, ?)')
      .run(data.name, data.sector, data.city || 'Brazzaville', data.partnershipScope);
  } else if (type === 'news') {
    cmcReq.db
      .prepare('INSERT INTO news_articles (title, category, published_date, summary, body) VALUES (?, ?, ?, ?, ?)')
      .run(data.title, data.category || 'Institutionnel', data.publishedDate || new Date().toISOString().slice(0, 10), data.summary, data.body);
  } else if (type === 'job') {
    cmcReq.db
      .prepare('INSERT INTO job_offers (title, department_code, location, contract_type, summary) VALUES (?, ?, ?, ?, ?)')
      .run(data.title, data.departmentCode, data.location || 'Brazzaville', data.contractType || 'CDI', data.summary);
  } else {
    res.status(400).json({ error: 'Type de contenu inconnu.' });
    return;
  }
  res.status(201).json({ ok: true });
});

// Guarantee JSON responses (never raw HTML) for unmatched or errored /api routes
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Point de terminaison API introuvable.' });
});

app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (res.headersSent) return;
  const status = typeof (err as { status?: number })?.status === 'number' ? (err as { status: number }).status : 500;
  const message = status === 400 ? 'Données de requête JSON invalides.' : 'Erreur interne du serveur API.';
  res.status(status).json({ error: message });
});

// ==========================================
// VITE MIDDLEWARE (DEV) & STATIC DIST (PROD)
// ==========================================

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: ['.run.app', '.aistudio.google.com', 'localhost', '127.0.0.1'],
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build dist/index.html introuvable.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CMC Platform Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
