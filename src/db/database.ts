import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

let productionConnection: Database.Database | null = null;

function initializeSchema(db: Database.Database) {
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cmc_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL CHECK(role IN ('direction','comptabilite','agent','formateur','participant','client')),
      password_hash TEXT NOT NULL,
      consent_accepted INTEGER NOT NULL DEFAULT 1,
      consent_at TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS departments (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      description TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ristourne_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      contribution_amount INTEGER NOT NULL CHECK(contribution_amount > 0),
      frequency TEXT NOT NULL CHECK(frequency IN ('HEBDOMADAIRE','BI_MENSUELLE','MENSUELLE')),
      duration_months INTEGER NOT NULL CHECK(duration_months > 0),
      management_fee_pct REAL NOT NULL DEFAULT 2.0,
      late_penalty_pct REAL NOT NULL DEFAULT 5.0,
      start_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIF' CHECK(status IN ('ACTIF','EN_PREPARATION','CLOTURE')),
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ristourne_campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id INTEGER NOT NULL REFERENCES ristourne_groups(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      cycle_number INTEGER NOT NULL DEFAULT 1,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'EN_COURS' CHECK(status IN ('EN_COURS','TERMINEE','PLANIFIEE'))
    );

    CREATE TABLE IF NOT EXISTS ristourne_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id INTEGER NOT NULL REFERENCES ristourne_groups(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id),
      participant_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      payout_order INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIF' CHECK(status IN ('ACTIF','RETARD','SUSPENDU')),
      joined_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ristourne_contributions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id INTEGER NOT NULL REFERENCES ristourne_groups(id) ON DELETE CASCADE,
      member_id INTEGER NOT NULL REFERENCES ristourne_members(id) ON DELETE CASCADE,
      campaign_id INTEGER REFERENCES ristourne_campaigns(id),
      period_label TEXT NOT NULL,
      amount INTEGER NOT NULL CHECK(amount > 0),
      fee_amount INTEGER NOT NULL DEFAULT 0,
      penalty_amount INTEGER NOT NULL DEFAULT 0,
      total_paid INTEGER NOT NULL CHECK(total_paid > 0),
      payment_method TEXT NOT NULL CHECK(payment_method IN ('MANUEL','MTN_MOMO','AIRTEL_MONEY')),
      transaction_ref TEXT NOT NULL,
      proof_note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'EN_ATTENTE' CHECK(status IN ('EN_ATTENTE','VERIFIE_AGENT','CONFIRME_COMPTA','REJETE')),
      verified_by_l1 INTEGER REFERENCES users(id),
      verified_by_l2 INTEGER REFERENCES users(id),
      receipt_number TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      confirmed_at TEXT,
      UNIQUE(payment_method, transaction_ref)
    );

    CREATE TABLE IF NOT EXISTS ristourne_distributions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id INTEGER NOT NULL REFERENCES ristourne_groups(id) ON DELETE CASCADE,
      member_id INTEGER NOT NULL REFERENCES ristourne_members(id) ON DELETE CASCADE,
      cycle_label TEXT NOT NULL,
      gross_amount INTEGER NOT NULL CHECK(gross_amount > 0),
      fee_retained INTEGER NOT NULL DEFAULT 0,
      net_amount INTEGER NOT NULL CHECK(net_amount > 0),
      scheduled_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PROGRAMMEE' CHECK(status IN ('PROGRAMMEE','VERSEE','CONFIRMEE_BENEFICIAIRE')),
      beneficiary_confirmed_at TEXT,
      receipt_number TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ristourne_claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id INTEGER NOT NULL REFERENCES ristourne_groups(id) ON DELETE CASCADE,
      member_id INTEGER NOT NULL REFERENCES ristourne_members(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OUVERTE' CHECK(status IN ('OUVERTE','EN_COURS','RESOLUE')),
      resolution_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS crm_leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      company TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      department_code TEXT NOT NULL REFERENCES departments(code),
      stage TEXT NOT NULL DEFAULT 'Nouveau prospect' CHECK(stage IN (
        'Nouveau prospect',
        'Prospect contacté',
        'Prospect qualifié',
        'Rendez-vous programmé',
        'Offre présentée',
        'Négociation',
        'Contrat conclu',
        'Prospect perdu'
      )),
      estimated_value INTEGER NOT NULL DEFAULT 0,
      commission_rate REAL NOT NULL DEFAULT 10.0,
      assigned_agent_id INTEGER REFERENCES users(id),
      next_followup_at TEXT,
      source TEXT NOT NULL DEFAULT 'Site Web',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS crm_activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES crm_leads(id) ON DELETE CASCADE,
      agent_id INTEGER REFERENCES users(id),
      activity_type TEXT NOT NULL CHECK(activity_type IN ('APPEL','WHATSAPP','EMAIL','RDV','RELANCE','NOTE')),
      summary TEXT NOT NULL,
      scheduled_at TEXT,
      completed INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS crm_contracts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      contract_code TEXT NOT NULL UNIQUE,
      lead_id INTEGER NOT NULL REFERENCES crm_leads(id) ON DELETE CASCADE,
      agent_id INTEGER REFERENCES users(id),
      department_code TEXT NOT NULL REFERENCES departments(code),
      client_name TEXT NOT NULL,
      contract_value INTEGER NOT NULL CHECK(contract_value >= 0),
      commission_rate REAL NOT NULL DEFAULT 10.0,
      commission_amount INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ACTIF' CHECK(status IN ('ACTIF','PAYE','ANNULE')),
      signed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS courses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('BANQUE','FINANCE','ENTREPRENEURIAT','ECONOMIE_NUMERIQUE','FORMATION_PRO')),
      instructor_id INTEGER REFERENCES users(id),
      instructor_name TEXT NOT NULL,
      price_fcfa INTEGER NOT NULL DEFAULT 0,
      duration_hours INTEGER NOT NULL DEFAULT 10,
      level TEXT NOT NULL DEFAULT 'Professionnel',
      summary TEXT NOT NULL,
      published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS course_modules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      order_index INTEGER NOT NULL,
      title TEXT NOT NULL,
      video_duration TEXT NOT NULL DEFAULT '18 min',
      lesson_content TEXT NOT NULL,
      pdf_title TEXT NOT NULL,
      pdf_summary TEXT NOT NULL,
      exercise_prompt TEXT NOT NULL,
      quiz_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS enrollments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id),
      student_name TEXT NOT NULL,
      student_email TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'EN_ATTENTE' CHECK(payment_status IN ('EN_ATTENTE','CONFIRME')),
      payment_method TEXT NOT NULL DEFAULT 'MANUEL',
      transaction_ref TEXT NOT NULL DEFAULT '',
      progress_pct INTEGER NOT NULL DEFAULT 0,
      completed_modules_json TEXT NOT NULL DEFAULT '[]',
      quiz_score INTEGER,
      certificate_code TEXT,
      enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS service_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_code TEXT NOT NULL UNIQUE,
      user_id INTEGER REFERENCES users(id),
      requester_name TEXT NOT NULL,
      requester_phone TEXT NOT NULL,
      requester_email TEXT NOT NULL DEFAULT '',
      company TEXT NOT NULL DEFAULT '',
      department_code TEXT NOT NULL REFERENCES departments(code),
      service_type TEXT NOT NULL,
      budget_estimate TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL,
      quote_amount INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'RECUE' CHECK(status IN ('RECUE','ETUDE','DEVIS_ENVOYE','EN_COURS','TERMINE')),
      assigned_to INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS accounting_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entry_code TEXT NOT NULL UNIQUE,
      entry_date TEXT NOT NULL DEFAULT (date('now')),
      department_code TEXT NOT NULL REFERENCES departments(code),
      ristourne_group_id INTEGER REFERENCES ristourne_groups(id),
      entry_type TEXT NOT NULL CHECK(entry_type IN ('RECETTE','DEPENSE','COMMISSION','COTISATION','DISTRIBUTION','FRAIS_GESTION')),
      amount INTEGER NOT NULL,
      description TEXT NOT NULL,
      reference_code TEXT NOT NULL DEFAULT '',
      reconciled INTEGER NOT NULL DEFAULT 0,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS partners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      sector TEXT NOT NULL,
      city TEXT NOT NULL DEFAULT 'Brazzaville',
      partnership_scope TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIF'
    );

    CREATE TABLE IF NOT EXISTS news_articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      published_date TEXT NOT NULL,
      summary TEXT NOT NULL,
      body TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS job_offers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      department_code TEXT NOT NULL REFERENCES departments(code),
      location TEXT NOT NULL DEFAULT 'Brazzaville',
      contract_type TEXT NOT NULL DEFAULT 'CDI / Commission',
      summary TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS job_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      offer_id INTEGER REFERENCES job_offers(id),
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL,
      city TEXT NOT NULL DEFAULT 'Brazzaville',
      motivation TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'APP' CHECK(channel IN ('APP','WHATSAPP','SMS')),
      read_flag INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER,
      actor_email TEXT NOT NULL DEFAULT 'system',
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Seed core 6 CMC departments (structural metadata, not fake data)
  const insertDept = db.prepare(`
    INSERT OR IGNORE INTO departments (code, name, short_name, description)
    VALUES (?, ?, ?, ?)
  `);
  const departmentsData: [string, string, string, string][] = [
    ['BANQUE_FINANCE', 'CMC Banque & Finance', 'Banque & Finance', 'Conseil en produits bancaires, éducation financière, gestion budgétaire, épargne et trésorerie des entreprises.'],
    ['FINANCEMENT_ASSURANCE', 'CMC Financement & Assurance', 'Financement & Assurance', 'Montage de dossiers de financement, business plans, orientation vers les crédits et présentation des produits d’assurance agréés.'],
    ['RISTOURNE', 'CMC Ristourne', 'Ristourne', 'Organisation et gestion centralisée des groupes de ristourne à comptabilité analytique strictement isolée.'],
    ['FORMATION_ACADEMIE', 'CMC Formation & Académie', 'Formation & Académie', 'Plateforme e-learning professionnelle : Banque, Finance, Entrepreneuriat, Économie Numérique et Métiers.'],
    ['ECONOMIE_NUMERIQUE', 'CMC Économie Numérique', 'Économie Numérique', 'Création de sites web, applications, e-commerce, automatisation, IA et digitalisation des PME congolaises.'],
    ['EXPERTISE_SERVICES', 'CMC Expertise & Services', 'Expertise & Services', 'Études de marché, études économiques, conseil en gestion, organisation commerciale et assistance administrative.'],
  ];
  for (const row of departmentsData) {
    insertDept.run(...row);
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS site_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      institution_name TEXT NOT NULL DEFAULT 'Caisse Mutuelle Conseil',
      site_slug TEXT NOT NULL DEFAULT 'caisse-mutuelle-conseil',
      custom_domain TEXT NOT NULL DEFAULT '',
      whatsapp_business TEXT NOT NULL DEFAULT '+242053120342',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.prepare(`
    INSERT OR IGNORE INTO site_settings (id, institution_name, site_slug, custom_domain, whatsapp_business)
    VALUES (1, 'Caisse Mutuelle Conseil', 'caisse-mutuelle-conseil', '', '+242053120342')
  `).run();
}

export function getDb(): Database.Database {
  if (!productionConnection) {
    const dbPath = path.join(dataDir, 'cmc_production.db');
    const db = new Database(dbPath);
    initializeSchema(db);
    productionConnection = db;
  }
  return productionConnection;
}
