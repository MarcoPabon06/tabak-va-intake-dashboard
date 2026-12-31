import Database from 'better-sqlite3'
import path from 'path'
import fs from 'fs'
import { formatIssueDate, syncMemoHeaderDate } from './documentHelpers'

const DB_PATH = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.join(process.cwd(), 'tabak.db')

let db: Database.Database

function getDb(): Database.Database {
  if (!db) {
    // Ensure the directory for the database file exists (important for volume mounts)
    const dbDir = path.dirname(DB_PATH)
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true })
    }

    db = new Database(DB_PATH)

    // WAL mode: writes go to a separate WAL file first, then are checkpointed
    // into the main DB file. We set synchronous=NORMAL for a good balance of
    // durability and performance, and run a checkpoint on startup to recover
    // any pages that were left in the WAL from a previous process exit.
    db.pragma('journal_mode = WAL')
    db.pragma('synchronous = NORMAL')
    db.pragma('foreign_keys = ON')
    db.pragma('busy_timeout = 10000') // Wait up to 10s during concurrent multi-user write bursts
    db.pragma('temp_store = MEMORY')
    db.pragma('cache_size = -64000') // 64MB page cache in RAM for instant reads

    // Checkpoint any leftover WAL pages from a previous run so the main DB
    // file is fully up-to-date before we start serving requests.
    db.pragma('wal_checkpoint(FULL)')

    console.log(`[db] Opened database at ${DB_PATH} with WAL & busy_timeout=10000`)
    initSchema(db)
  }
  return db
}

function initSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('master', 'superadmin', 'admin', 'qa', 'regular')),
      display_name TEXT,
      email TEXT,
      active INTEGER DEFAULT 1,
      lob TEXT DEFAULT 'VA' CHECK(lob IN ('VA', 'SSD', 'APPS')),
      permissions TEXT,
      must_change_password INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_by TEXT DEFAULT 'self',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_pwd_reset_hash ON password_reset_tokens(token_hash);
    CREATE INDEX IF NOT EXISTS idx_pwd_reset_user ON password_reset_tokens(user_id);

    CREATE TABLE IF NOT EXISTS agents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      active INTEGER DEFAULT 1,
      lob TEXT DEFAULT 'VA' CHECK(lob IN ('VA', 'SSD'))
    );

    CREATE TABLE IF NOT EXISTS daily_performance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      agent_name TEXT NOT NULL,
      capd INTEGER DEFAULT 0,
      inbound_calls INTEGER DEFAULT 0,
      case_rejected INTEGER DEFAULT 0,
      crh INTEGER DEFAULT 0,
      signed_retainers INTEGER DEFAULT 0,
      unsigned_retainers INTEGER DEFAULT 0,
      converted_cases INTEGER DEFAULT 0,
      rfc_sent INTEGER DEFAULT 0,
      total_case_wanted INTEGER DEFAULT 0,
      signed_success_rate REAL DEFAULT 0,
      week_label TEXT DEFAULT '',
      present TEXT DEFAULT 'SI',
      ura INTEGER DEFAULT 0,
      reprocess INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(date, agent_name)
    );

    CREATE INDEX IF NOT EXISTS idx_perf_date ON daily_performance(date);
    CREATE INDEX IF NOT EXISTS idx_perf_agent ON daily_performance(agent_name);
    CREATE INDEX IF NOT EXISTS idx_perf_date_agent ON daily_performance(date, agent_name);

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS qa_evaluations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agent_name TEXT NOT NULL,
      evaluator_name TEXT,
      call_id TEXT,
      eval_date TEXT NOT NULL,
      overall_score REAL NOT NULL,
      score_introduction REAL DEFAULT 0,
      score_pk_policies REAL DEFAULT 0,
      score_eligibility REAL DEFAULT 0,
      score_deadline REAL DEFAULT 0,
      score_documentation REAL DEFAULT 0,
      score_objection REAL DEFAULT 0,
      zt_attorney_escalation INTEGER DEFAULT 0,
      zt_legal_misrepresentation INTEGER DEFAULT 0,
      zt_undocumented INTEGER DEFAULT 0,
      feedback TEXT,
      tier TEXT,
      status TEXT DEFAULT 'Pending Acknowledgement',
      acknowledged_at TEXT,
      dispute_reason TEXT,
      disputed_at TEXT,
      resolution_notes TEXT,
      resolved_at TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_qa_agent ON qa_evaluations(agent_name);
    CREATE INDEX IF NOT EXISTS idx_qa_date ON qa_evaluations(eval_date);

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      link TEXT,
      read INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(username);
    CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(read);

    CREATE TABLE IF NOT EXISTS coaching_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agent_name TEXT NOT NULL,
      coach_name TEXT NOT NULL,
      session_date TEXT NOT NULL,
      focus_areas TEXT NOT NULL,
      linked_evaluation_id INTEGER,
      discussion_notes TEXT,
      commitments_agent TEXT,
      commitments_coach TEXT,
      follow_up_date TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY(linked_evaluation_id) REFERENCES qa_evaluations(id)
    );
    CREATE INDEX IF NOT EXISTS idx_coaching_agent ON coaching_sessions(agent_name);

    CREATE TABLE IF NOT EXISTS pip_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agent_name TEXT NOT NULL,
      creator_name TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      target_score REAL NOT NULL,
      current_avg_score REAL,
      status TEXT DEFAULT 'Active',
      check_in_frequency TEXT,
      attachment_path TEXT,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_pip_agent ON pip_plans(agent_name);

    CREATE TABLE IF NOT EXISTS coaching_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agent_name TEXT NOT NULL,
      linked_evaluation_id INTEGER,
      status TEXT DEFAULT 'Pending' CHECK(status IN ('Pending', 'Scheduled', 'Declined', 'Completed')),
      requested_at TEXT DEFAULT (datetime('now')),
      preferred_date TEXT,
      agent_notes TEXT,
      coach_notes TEXT,
      scheduled_coaching_id INTEGER,
      FOREIGN KEY(linked_evaluation_id) REFERENCES qa_evaluations(id),
      FOREIGN KEY(scheduled_coaching_id) REFERENCES coaching_sessions(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS idx_coaching_requests_agent ON coaching_requests(agent_name);
    CREATE INDEX IF NOT EXISTS idx_coaching_requests_status ON coaching_requests(status);

    CREATE TABLE IF NOT EXISTS time_off_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL,
      agent_name TEXT NOT NULL,
      lob TEXT NOT NULL CHECK(lob IN ('VA', 'SSD', 'APPS')),
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      reason TEXT,
      status TEXT DEFAULT 'Pending' CHECK(status IN ('Pending', 'Approved', 'Rejected', 'Cancelled')),
      reviewed_by TEXT,
      reviewed_at TEXT,
      manager_notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY(username) REFERENCES users(username)
    );
    CREATE INDEX IF NOT EXISTS idx_timeoff_dates ON time_off_requests(start_date, end_date);
    CREATE INDEX IF NOT EXISTS idx_timeoff_lob ON time_off_requests(lob);
    CREATE INDEX IF NOT EXISTS idx_timeoff_status ON time_off_requests(status);

    CREATE TABLE IF NOT EXISTS apps_team_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id TEXT UNIQUE NOT NULL,
      client_name TEXT NOT NULL,
      date_completed TEXT NOT NULL,
      converted TEXT NOT NULL CHECK(converted IN ('YES', 'NO')),
      reason_not_converted TEXT,
      other_reason TEXT,
      rep_username TEXT NOT NULL,
      rep_name TEXT NOT NULL,
      converted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_apps_lead ON apps_team_entries(lead_id);
    CREATE INDEX IF NOT EXISTS idx_apps_date ON apps_team_entries(date_completed);
    CREATE INDEX IF NOT EXISTS idx_apps_converted ON apps_team_entries(converted);
    CREATE INDEX IF NOT EXISTS idx_apps_converted_at ON apps_team_entries(converted_at);
    CREATE INDEX IF NOT EXISTS idx_apps_rep ON apps_team_entries(rep_username);

    CREATE TABLE IF NOT EXISTS va_lead_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rep_name TEXT NOT NULL,
      rep_username TEXT NOT NULL,
      veteran_name TEXT NOT NULL,
      lead_id TEXT,
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Sent E-Sign', 'Sign Follow Up', 'Signed E-Sign', 'Client Refused Help', 'Case Rejected')),
      outcome_reason TEXT,
      other_reason_notes TEXT,
      signed_at TEXT,
      import_batch_id TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      last_edited_by TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_va_leads_date ON va_lead_records(date);
    CREATE INDEX IF NOT EXISTS idx_va_leads_rep ON va_lead_records(rep_username);
    CREATE INDEX IF NOT EXISTS idx_va_leads_date_rep ON va_lead_records(date, rep_username);
    CREATE INDEX IF NOT EXISTS idx_va_leads_date_repname ON va_lead_records(date, rep_name);
    CREATE INDEX IF NOT EXISTS idx_va_leads_status_date ON va_lead_records(status, date);
    CREATE INDEX IF NOT EXISTS idx_va_leads_status ON va_lead_records(status);
    CREATE INDEX IF NOT EXISTS idx_va_leads_lead_id ON va_lead_records(lead_id);

    CREATE TABLE IF NOT EXISTS ssd_lead_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rep_name TEXT NOT NULL,
      rep_username TEXT NOT NULL,
      client_name TEXT NOT NULL,
      lead_id TEXT,
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN (
        'Sent E-Sign',
        'Paper Retainer Sent',
        'Signed E-Sign',
        'Intake Complete - Pending Review',
        'Client Refused Help',
        'Case Rejected',
        'Sent RFC',
        'Appointment Rescheduled'
      )),
      claim_type TEXT,
      outcome_reason TEXT,
      other_reason_notes TEXT,
      signed_at TEXT,
      converted_at TEXT,
      is_converted INTEGER DEFAULT 0,
      import_batch_id TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      last_edited_by TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_ssd_leads_date ON ssd_lead_records(date);
    CREATE INDEX IF NOT EXISTS idx_ssd_leads_rep ON ssd_lead_records(rep_username);
    CREATE INDEX IF NOT EXISTS idx_ssd_leads_date_rep ON ssd_lead_records(date, rep_username);
    CREATE INDEX IF NOT EXISTS idx_ssd_leads_date_repname ON ssd_lead_records(date, rep_name);
    CREATE INDEX IF NOT EXISTS idx_ssd_leads_status_date ON ssd_lead_records(status, date);
    CREATE INDEX IF NOT EXISTS idx_ssd_leads_status ON ssd_lead_records(status);
    CREATE INDEX IF NOT EXISTS idx_ssd_leads_lead_id ON ssd_lead_records(lead_id);
    CREATE INDEX IF NOT EXISTS idx_ssd_leads_claim_type ON ssd_lead_records(claim_type);
    CREATE INDEX IF NOT EXISTS idx_ssd_leads_converted ON ssd_lead_records(is_converted, date);

    CREATE TABLE IF NOT EXISTS upload_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      username TEXT NOT NULL,
      user_name TEXT,
      upload_type TEXT NOT NULL,
      filename TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL,
      file_hash_sha256 TEXT NOT NULL,
      rows_processed INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'SUCCESS',
      details TEXT,
      ip_address TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_username TEXT NOT NULL,
      actor_name TEXT,
      actor_role TEXT,
      action TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'ADMIN',
      target_type TEXT,
      target_id TEXT,
      details TEXT,
      severity TEXT DEFAULT 'INFO',
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_admin_activity_created ON admin_activity_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_admin_activity_category ON admin_activity_logs(category);
    CREATE INDEX IF NOT EXISTS idx_admin_activity_action ON admin_activity_logs(action);
    CREATE INDEX IF NOT EXISTS idx_upload_audit_user ON upload_audit_logs(username);
    CREATE INDEX IF NOT EXISTS idx_upload_audit_type ON upload_audit_logs(upload_type);
    CREATE INDEX IF NOT EXISTS idx_upload_audit_date ON upload_audit_logs(created_at);

    CREATE TABLE IF NOT EXISTS import_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id TEXT UNIQUE NOT NULL,
      lob TEXT NOT NULL CHECK(lob IN ('VA', 'SSD', 'APPS', 'ALL')),
      upload_type TEXT NOT NULL,
      filename TEXT NOT NULL,
      user_id INTEGER,
      username TEXT NOT NULL,
      user_name TEXT,
      records_created INTEGER DEFAULT 0,
      records_updated INTEGER DEFAULT 0,
      snapshot_data TEXT,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'ROLLED_BACK')),
      created_at TEXT DEFAULT (datetime('now')),
      rolled_back_at TEXT,
      rolled_back_by TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_import_batches_lob ON import_batches(lob, created_at);
    CREATE INDEX IF NOT EXISTS idx_import_batches_batch_id ON import_batches(batch_id);

    CREATE TABLE IF NOT EXISTS ssd_converted_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id TEXT NOT NULL,
      client_name TEXT NOT NULL,
      date_converted TEXT NOT NULL,
      rep_name TEXT NOT NULL,
      rep_username TEXT,
      raw_tags TEXT,
      import_batch_id TEXT,
      imported_by TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_ssd_converted_date ON ssd_converted_records(date_converted);
    CREATE INDEX IF NOT EXISTS idx_ssd_converted_lead_id ON ssd_converted_records(lead_id);
    CREATE INDEX IF NOT EXISTS idx_ssd_converted_rep ON ssd_converted_records(rep_name);
    CREATE INDEX IF NOT EXISTS idx_ssd_converted_batch ON ssd_converted_records(import_batch_id);
    CREATE INDEX IF NOT EXISTS idx_ssd_converted_date_rep ON ssd_converted_records(date_converted, rep_name);

    CREATE TABLE IF NOT EXISTS saved_ai_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      report_type TEXT NOT NULL,
      lob TEXT NOT NULL,
      date_from TEXT NOT NULL,
      date_to TEXT NOT NULL,
      custom_prompt TEXT,
      content_markdown TEXT NOT NULL,
      content_html TEXT NOT NULL,
      generated_by TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_ai_reports_date ON saved_ai_reports(created_at);
    CREATE INDEX IF NOT EXISTS idx_ai_reports_lob ON saved_ai_reports(lob);

    DROP TABLE IF EXISTS va_scheduled_callbacks;
    DROP TABLE IF EXISTS va_scheduled_callbacks_tmp;

    CREATE TABLE IF NOT EXISTS communication_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      content TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_lob TEXT,
      target_users TEXT,
      issuing_entity TEXT DEFAULT 'Andes Workforce, LLC (for Tabak Law, LLC)',
      created_by_id INTEGER,
      created_by_name TEXT NOT NULL,
      created_by_username TEXT NOT NULL,
      created_by_role TEXT NOT NULL,
      require_signature INTEGER DEFAULT 1,
      deadline_date TEXT,
      is_urgent INTEGER DEFAULT 0,
      status TEXT DEFAULT 'PUBLISHED',
      void_reason TEXT,
      voided_at TEXT,
      voided_by_username TEXT,
      voided_by_name TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_comm_docs_created ON communication_documents(created_at);
    CREATE INDEX IF NOT EXISTS idx_comm_docs_target_type ON communication_documents(target_type);
    CREATE INDEX IF NOT EXISTS idx_comm_docs_status ON communication_documents(status);

    CREATE TABLE IF NOT EXISTS document_acknowledgements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      username TEXT NOT NULL,
      user_display_name TEXT NOT NULL,
      user_lob TEXT,
      status TEXT DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'SIGNED', 'VOIDED')),
      signature_text TEXT,
      signed_at TEXT,
      ip_address TEXT,
      user_agent TEXT,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY(document_id) REFERENCES communication_documents(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_doc_ack_doc_id ON document_acknowledgements(document_id);
    CREATE INDEX IF NOT EXISTS idx_doc_ack_username ON document_acknowledgements(username);
    CREATE INDEX IF NOT EXISTS idx_doc_ack_status ON document_acknowledgements(status);
    CREATE INDEX IF NOT EXISTS idx_doc_ack_user_status ON document_acknowledgements(username, status);

    CREATE TABLE IF NOT EXISTS va_dialer_efficiency_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      agent_name TEXT NOT NULL,
      agent_username TEXT,
      lob TEXT DEFAULT 'VA',
      avg_talk_time TEXT,
      total_talk_time_sec INTEGER DEFAULT 0,
      time_available_sec INTEGER DEFAULT 0,
      wrap_up_time_sec INTEGER DEFAULT 0,
      busy_time_sec INTEGER DEFAULT 0,
      offline_time_sec INTEGER DEFAULT 0,
      inbound_talk_time_sec INTEGER DEFAULT 0,
      outbound_talk_time_sec INTEGER DEFAULT 0,
      calls_made INTEGER DEFAULT 0,
      calls_received INTEGER DEFAULT 0,
      calls_recycled INTEGER DEFAULT 0,
      calls_declined INTEGER DEFAULT 0,
      calls_missed INTEGER DEFAULT 0,
      total_calls_handled INTEGER DEFAULT 0,
      avg_wrap_up_per_call_sec REAL DEFAULT 0,
      is_narrative_rep INTEGER DEFAULT 0,
      is_onboarding_rep INTEGER DEFAULT 0,
      meeting_credit_sec INTEGER DEFAULT 0,
      meeting_notes TEXT,
      exception_status TEXT DEFAULT 'NONE' CHECK(exception_status IN ('NONE', 'APPROVED_EXCEPTION', 'PENDING_REVIEW', 'REJECTED')),
      exception_reason TEXT,
      exception_reviewed_by TEXT,
      exception_reviewed_at TEXT,
      wrap_up_status TEXT DEFAULT 'COMPLIANT' CHECK(wrap_up_status IN ('COMPLIANT', 'WARNING', 'VIOLATION', 'EXCUSED')),
      busy_status TEXT DEFAULT 'COMPLIANT' CHECK(busy_status IN ('COMPLIANT', 'WARNING', 'VIOLATION', 'EXCUSED')),
      raw_date_range TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_va_dialer_eff_date_agent ON va_dialer_efficiency_records(date, agent_name);
    CREATE INDEX IF NOT EXISTS idx_va_dialer_eff_date ON va_dialer_efficiency_records(date);
    CREATE INDEX IF NOT EXISTS idx_va_dialer_eff_agent ON va_dialer_efficiency_records(agent_name);
    CREATE INDEX IF NOT EXISTS idx_va_dialer_eff_status ON va_dialer_efficiency_records(wrap_up_status, busy_status);

    CREATE TABLE IF NOT EXISTS va_dialer_narrative_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      week_start_date TEXT NOT NULL,
      agent_name TEXT NOT NULL,
      agent_username TEXT,
      assigned_by TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_va_narrative_week_agent ON va_dialer_narrative_assignments(week_start_date, agent_name);
    CREATE INDEX IF NOT EXISTS idx_va_narrative_week ON va_dialer_narrative_assignments(week_start_date);
  `)

  // Run self-healing schema migrations for new columns
  const alterColumns = [
    { table: 'communication_documents', column: 'void_reason', definition: 'TEXT' },
    { table: 'communication_documents', column: 'voided_at', definition: 'TEXT' },
    { table: 'communication_documents', column: 'voided_by_username', definition: 'TEXT' },
    { table: 'communication_documents', column: 'voided_by_name', definition: 'TEXT' },
    { table: 'users', column: 'display_name', definition: 'TEXT' },
    { table: 'users', column: 'active', definition: 'INTEGER DEFAULT 1' },
    { table: 'users', column: 'lob', definition: "TEXT DEFAULT 'VA' CHECK(lob IN ('VA', 'SSD', 'APPS'))" },
    { table: 'agents', column: 'lob', definition: "TEXT DEFAULT 'VA' CHECK(lob IN ('VA', 'SSD', 'APPS'))" },
    { table: 'daily_performance', column: 'converted_cases', definition: 'INTEGER DEFAULT 0' },
    { table: 'daily_performance', column: 'rfc_sent', definition: 'INTEGER DEFAULT 0' },
    { table: 'daily_performance', column: 'total_case_wanted', definition: 'INTEGER DEFAULT 0' },
    { table: 'daily_performance', column: 'signed_success_rate', definition: 'REAL DEFAULT 0' },
    { table: 'qa_evaluations', column: 'status', definition: "TEXT DEFAULT 'Pending Acknowledgement'" },
    { table: 'qa_evaluations', column: 'acknowledged_at', definition: 'TEXT' },
    { table: 'qa_evaluations', column: 'dispute_reason', definition: 'TEXT' },
    { table: 'qa_evaluations', column: 'disputed_at', definition: 'TEXT' },
    { table: 'qa_evaluations', column: 'resolution_notes', definition: 'TEXT' },
    { table: 'qa_evaluations', column: 'resolved_at', definition: 'TEXT' },
    { table: 'coaching_sessions', column: 'follow_up_status', definition: "TEXT DEFAULT 'Pending'" },
    { table: 'coaching_sessions', column: 'follow_up_notes', definition: 'TEXT' },
    { table: 'coaching_sessions', column: 'follow_up_completed_at', definition: 'TEXT' },
    { table: 'coaching_sessions', column: 'updated_at', definition: 'TEXT' },
    { table: 'coaching_sessions', column: 'last_edited_by', definition: 'TEXT' },
    { table: 'ssd_lead_records', column: 'import_batch_id', definition: 'TEXT' },
    { table: 'ssd_lead_records', column: 'converted_at', definition: 'TEXT' },
    { table: 'ssd_lead_records', column: 'is_converted', definition: 'INTEGER DEFAULT 0' },
    { table: 'ssd_lead_records', column: 'claim_type', definition: 'TEXT' },
    { table: 'ssd_lead_records', column: 'signed_at', definition: 'TEXT' },
    { table: 'ssd_lead_records', column: 'last_edited_by', definition: 'TEXT' },
    { table: 'va_lead_records', column: 'import_batch_id', definition: 'TEXT' },
    { table: 'va_lead_records', column: 'signed_at', definition: 'TEXT' },
    { table: 'va_lead_records', column: 'last_edited_by', definition: 'TEXT' },
  ]

  for (const alter of alterColumns) {
    try {
      db.prepare(`ALTER TABLE ${alter.table} ADD COLUMN ${alter.column} ${alter.definition}`).run()
    } catch (e: any) {
      // Silently ignore if column already exists or table doesn't exist yet
      if (!e.message.includes('duplicate column name') && !e.message.includes('already exists')) {
        console.warn(`[db] Note on table ${alter.table} add ${alter.column}:`, e.message)
      }
    }
  }

  // Create indexes for columns that were added/migrated
  try {
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_ssd_leads_batch_id ON ssd_lead_records(import_batch_id);
      CREATE INDEX IF NOT EXISTS idx_va_leads_batch_id ON va_lead_records(import_batch_id);
    `)
  } catch (e: any) {
    console.warn('[db] Failed to create batch_id indexes:', e.message)
  }

  // Migrate users table schema if it lacks 'APPS' in CHECK constraint
  try {
    const userTableInfo = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get() as { sql: string } | undefined
    if (userTableInfo && userTableInfo.sql && !userTableInfo.sql.includes("'APPS'")) {
      db.pragma('foreign_keys = OFF')
      db.exec(`
        CREATE TABLE users_tmp (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('master', 'regular')),
          display_name TEXT,
          active INTEGER DEFAULT 1,
          lob TEXT DEFAULT 'VA' CHECK(lob IN ('VA', 'SSD', 'APPS')),
          created_at TEXT DEFAULT (datetime('now'))
        );
        INSERT INTO users_tmp SELECT id, username, password_hash, role, display_name, active, lob, created_at FROM users;
        DROP TABLE users;
        ALTER TABLE users_tmp RENAME TO users;
      `)
      db.pragma('foreign_keys = ON')
      console.log('[db] Migrated users table to include APPS LOB CHECK constraint')
    }
  } catch (e: any) {
    console.error('Failed to migrate users schema:', e.message)
  }

  // Migrate agents table schema if it lacks 'APPS' in CHECK constraint
  try {
    const agentTableInfo = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='agents'").get() as { sql: string } | undefined
    if (agentTableInfo && agentTableInfo.sql && !agentTableInfo.sql.includes("'APPS'")) {
      db.pragma('foreign_keys = OFF')
      db.exec(`
        CREATE TABLE agents_tmp (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT UNIQUE NOT NULL,
          active INTEGER DEFAULT 1,
          lob TEXT DEFAULT 'VA' CHECK(lob IN ('VA', 'SSD', 'APPS'))
        );
        INSERT INTO agents_tmp SELECT id, name, active, lob FROM agents;
        DROP TABLE agents;
        ALTER TABLE agents_tmp RENAME TO agents;
      `)
      db.pragma('foreign_keys = ON')
      console.log('[db] Migrated agents table to include APPS LOB CHECK constraint')
    }
  } catch (e: any) {
    console.error('Failed to migrate agents schema:', e.message)
  }

  // Migrate time_off_requests table schema if it lacks 'APPS' or 'Cancelled' status in CHECK constraint
  try {
    const tableInfo = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='time_off_requests'").get() as { sql: string } | undefined
    if (tableInfo && tableInfo.sql && (!tableInfo.sql.includes('Cancelled') || !tableInfo.sql.includes("'APPS'"))) {
      db.pragma('foreign_keys = OFF')
      db.exec(`
        CREATE TABLE time_off_requests_tmp (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT NOT NULL,
          agent_name TEXT NOT NULL,
          lob TEXT NOT NULL CHECK(lob IN ('VA', 'SSD', 'APPS')),
          start_date TEXT NOT NULL,
          end_date TEXT NOT NULL,
          reason TEXT,
          status TEXT DEFAULT 'Pending' CHECK(status IN ('Pending', 'Approved', 'Rejected', 'Cancelled')),
          reviewed_by TEXT,
          reviewed_at TEXT,
          manager_notes TEXT,
          created_at TEXT DEFAULT (datetime('now')),
          FOREIGN KEY(username) REFERENCES users(username)
        );
        INSERT INTO time_off_requests_tmp SELECT * FROM time_off_requests;
        DROP TABLE time_off_requests;
        ALTER TABLE time_off_requests_tmp RENAME TO time_off_requests;
        CREATE INDEX IF NOT EXISTS idx_timeoff_dates ON time_off_requests(start_date, end_date);
        CREATE INDEX IF NOT EXISTS idx_timeoff_lob ON time_off_requests(lob);
        CREATE INDEX IF NOT EXISTS idx_timeoff_status ON time_off_requests(status);
      `)
      db.pragma('foreign_keys = ON')
      console.log('[db] Migrated time_off_requests table to include APPS LOB & Cancelled status CHECK constraint')
    }
  } catch (e: any) {
    console.error('Failed to migrate time_off_requests schema:', e.message)
  }

  // Migrate document_acknowledgements schema if it lacks 'VOIDED' in CHECK constraint
  try {
    const docAckInfo = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='document_acknowledgements'").get() as { sql: string } | undefined
    if (docAckInfo && docAckInfo.sql && !docAckInfo.sql.includes('VOIDED')) {
      db.pragma('foreign_keys = OFF')
      db.exec(`
        CREATE TABLE document_acknowledgements_tmp (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          document_id INTEGER NOT NULL,
          user_id INTEGER NOT NULL,
          username TEXT NOT NULL,
          user_display_name TEXT NOT NULL,
          user_lob TEXT,
          status TEXT DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'SIGNED', 'VOIDED')),
          signature_text TEXT,
          signed_at TEXT,
          ip_address TEXT,
          user_agent TEXT,
          notes TEXT,
          created_at TEXT DEFAULT (datetime('now')),
          FOREIGN KEY(document_id) REFERENCES communication_documents(id) ON DELETE CASCADE
        );
        INSERT INTO document_acknowledgements_tmp SELECT * FROM document_acknowledgements;
        DROP TABLE document_acknowledgements;
        ALTER TABLE document_acknowledgements_tmp RENAME TO document_acknowledgements;
        CREATE INDEX IF NOT EXISTS idx_doc_ack_doc_id ON document_acknowledgements(document_id);
        CREATE INDEX IF NOT EXISTS idx_doc_ack_username ON document_acknowledgements(username);
        CREATE INDEX IF NOT EXISTS idx_doc_ack_status ON document_acknowledgements(status);
        CREATE INDEX IF NOT EXISTS idx_doc_ack_user_status ON document_acknowledgements(username, status);
      `)
      db.pragma('foreign_keys = ON')
      console.log('[db] Migrated document_acknowledgements table to include VOIDED status')
    }
  } catch (e: any) {
    console.error('Failed to migrate document_acknowledgements schema:', e.message)
  }

  // Migrate users table schema if it lacks 'permissions' or 'email' column or 'admin' role CHECK constraint
  try {
    const userCols = db.prepare("PRAGMA table_info(users)").all() as { name: string }[]
    const hasEmail = userCols.some(c => c.name === 'email')
    if (!hasEmail) {
      db.exec("ALTER TABLE users ADD COLUMN email TEXT")
      console.log('[db] Added email column to users table')
    }

    const userTableInfo = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get() as { sql: string } | undefined
    if (userTableInfo && userTableInfo.sql && (!userTableInfo.sql.includes('permissions') || !userTableInfo.sql.includes('admin') || !userTableInfo.sql.includes("'qa'"))) {
      db.pragma('foreign_keys = OFF')
      db.exec(`
        CREATE TABLE users_tmp (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('master', 'superadmin', 'admin', 'qa', 'regular')),
          display_name TEXT,
          email TEXT,
          active INTEGER DEFAULT 1,
          lob TEXT DEFAULT 'VA' CHECK(lob IN ('VA', 'SSD', 'APPS')),
          permissions TEXT,
          created_at TEXT DEFAULT (datetime('now'))
        );
        INSERT INTO users_tmp (id, username, password_hash, role, display_name, email, active, lob, permissions, created_at)
        SELECT id, username, password_hash, role, display_name, email, active, lob, permissions, created_at FROM users;
        DROP TABLE users;
        ALTER TABLE users_tmp RENAME TO users;
      `)
      db.pragma('foreign_keys = ON')
      console.log('[db] Migrated users table to include permissions column & superadmin/admin/qa role CHECK constraints')
    }

    const updatedUserCols = db.prepare("PRAGMA table_info(users)").all() as { name: string }[]
    const hasMustChange = updatedUserCols.some(c => c.name === 'must_change_password')
    if (!hasMustChange) {
      db.exec("ALTER TABLE users ADD COLUMN must_change_password INTEGER DEFAULT 0")
      console.log('[db] Added must_change_password column to users table')
    }
  } catch (e: any) {
    console.error('Failed to migrate users schema:', e.message)
  }

  // Migrate ssd_lead_records schema if it lacks 'Intake Complete - Pending Review' in CHECK constraint
  try {
    const ssdTableInfo = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='ssd_lead_records'").get() as { sql: string } | undefined
    if (ssdTableInfo && ssdTableInfo.sql && !ssdTableInfo.sql.includes('Intake Complete - Pending Review')) {
      db.pragma('foreign_keys = OFF')
      db.exec(`
        CREATE TABLE ssd_lead_records_tmp (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          rep_name TEXT NOT NULL,
          rep_username TEXT NOT NULL,
          client_name TEXT NOT NULL,
          lead_id TEXT,
          date TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN (
            'Sent E-Sign',
            'Paper Retainer Sent',
            'Signed E-Sign',
            'Intake Complete - Pending Review',
            'Client Refused Help',
            'Case Rejected',
            'Sent RFC',
            'Appointment Rescheduled'
          )),
          claim_type TEXT,
          outcome_reason TEXT,
          other_reason_notes TEXT,
          signed_at TEXT,
          converted_at TEXT,
          is_converted INTEGER DEFAULT 0,
          import_batch_id TEXT,
          created_at TEXT DEFAULT (datetime('now')),
          updated_at TEXT DEFAULT (datetime('now')),
          last_edited_by TEXT
        );
        INSERT INTO ssd_lead_records_tmp (
          id, rep_name, rep_username, client_name, lead_id, date, status,
          claim_type, outcome_reason, other_reason_notes, signed_at, converted_at,
          is_converted, import_batch_id, created_at, updated_at, last_edited_by
        )
        SELECT
          id, rep_name, rep_username, client_name, lead_id, date, status,
          claim_type, outcome_reason, other_reason_notes, signed_at, converted_at,
          is_converted, import_batch_id, created_at, updated_at, last_edited_by
        FROM ssd_lead_records;
        DROP TABLE ssd_lead_records;
        ALTER TABLE ssd_lead_records_tmp RENAME TO ssd_lead_records;
        CREATE INDEX IF NOT EXISTS idx_ssd_leads_date ON ssd_lead_records(date);
        CREATE INDEX IF NOT EXISTS idx_ssd_leads_rep ON ssd_lead_records(rep_username);
        CREATE INDEX IF NOT EXISTS idx_ssd_leads_date_rep ON ssd_lead_records(date, rep_username);
        CREATE INDEX IF NOT EXISTS idx_ssd_leads_date_repname ON ssd_lead_records(date, rep_name);
        CREATE INDEX IF NOT EXISTS idx_ssd_leads_status_date ON ssd_lead_records(status, date);
        CREATE INDEX IF NOT EXISTS idx_ssd_leads_status ON ssd_lead_records(status);
        CREATE INDEX IF NOT EXISTS idx_ssd_leads_lead_id ON ssd_lead_records(lead_id);
        CREATE INDEX IF NOT EXISTS idx_ssd_leads_claim_type ON ssd_lead_records(claim_type);
        CREATE INDEX IF NOT EXISTS idx_ssd_leads_converted ON ssd_lead_records(is_converted, date);
        CREATE INDEX IF NOT EXISTS idx_ssd_leads_batch_id ON ssd_lead_records(import_batch_id);
      `)
      db.pragma('foreign_keys = ON')
      console.log('[db] Migrated ssd_lead_records table to include Intake Complete - Pending Review status')
    }
  } catch (e: any) {
    console.error('Failed to migrate ssd_lead_records schema:', e.message)
  }

  // Retroactive PII Anonymization & Scheduled Callbacks Table Purge
  try {
    const maskNameForDb = (rawName: any, leadId?: any): string => {
      const cleanLeadId =
        leadId !== null && leadId !== undefined && String(leadId).trim() !== '' && String(leadId).trim() !== '—'
          ? String(leadId).trim()
          : ''
      if (rawName === null || rawName === undefined) {
        return cleanLeadId ? `Lead #${cleanLeadId}` : 'C***'
      }
      const sanitized = String(rawName).replace(/^'+/, '').trim()
      if (!sanitized || /^unknown(\s+client)?$/i.test(sanitized) || /^unnamed(\s+client)?$/i.test(sanitized)) {
        return cleanLeadId ? `Lead #${cleanLeadId}` : 'C***'
      }
      if (/^lead\s*#/i.test(sanitized)) return sanitized
      if (/^[A-Za-zÀ-ÿ0-9]\*{3}(\s+[A-Za-zÀ-ÿ0-9]\*{3})*$/.test(sanitized)) {
        return sanitized
          .split(/\s+/)
          .map((t) => `${t.charAt(0).toUpperCase()}***`)
          .join(' ')
      }
      const tokens = sanitized
        .replace(/[,.;:()[\]/\\_-]+/g, ' ')
        .split(/\s+/)
        .map((w) => w.replace(/[^A-Za-zÀ-ÿ0-9*]/g, ''))
        .filter(Boolean)
      if (tokens.length === 0) {
        return cleanLeadId ? `Lead #${cleanLeadId}` : 'C***'
      }
      return tokens
        .slice(0, 4)
        .map((token) => `${token.charAt(0).toUpperCase()}***`)
        .join(' ')
    }

    let totalMaskedCount = 0

    // 1. Ensure va_scheduled_callbacks is completely dropped
    const cbTableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='va_scheduled_callbacks'").get()
    if (cbTableExists) {
      db.exec('DROP TABLE IF EXISTS va_scheduled_callbacks; DROP TABLE IF EXISTS va_scheduled_callbacks_tmp;')
      totalMaskedCount++
      console.log('[db] Dropped legacy va_scheduled_callbacks table')
    }

    // Clear any legacy phone_number or scheduled_callback_id values in va_lead_records if those columns exist
    try {
      const vaCols = db.prepare('PRAGMA table_info(va_lead_records)').all() as { name: string }[]
      if (vaCols.some((c) => c.name === 'phone_number')) {
        db.exec('UPDATE va_lead_records SET phone_number = NULL WHERE phone_number IS NOT NULL')
      }
      if (vaCols.some((c) => c.name === 'scheduled_callback_id')) {
        db.exec('UPDATE va_lead_records SET scheduled_callback_id = NULL WHERE scheduled_callback_id IS NOT NULL')
      }
    } catch {}

    // 2. Retroactively mask va_lead_records.veteran_name
    const vaRows = db.prepare('SELECT id, veteran_name, lead_id FROM va_lead_records').all() as { id: number; veteran_name: string; lead_id: string | null }[]
    const updVaStmt = db.prepare('UPDATE va_lead_records SET veteran_name = ? WHERE id = ?')
    db.transaction(() => {
      for (const r of vaRows) {
        const masked = maskNameForDb(r.veteran_name, r.lead_id)
        if (r.veteran_name !== masked) {
          updVaStmt.run(masked, r.id)
          totalMaskedCount++
        }
      }
    })()

    // 3. Retroactively mask ssd_lead_records.client_name
    const ssdRows = db.prepare('SELECT id, client_name, lead_id FROM ssd_lead_records').all() as { id: number; client_name: string; lead_id: string | null }[]
    const updSsdStmt = db.prepare('UPDATE ssd_lead_records SET client_name = ? WHERE id = ?')
    db.transaction(() => {
      for (const r of ssdRows) {
        const masked = maskNameForDb(r.client_name, r.lead_id)
        if (r.client_name !== masked) {
          updSsdStmt.run(masked, r.id)
          totalMaskedCount++
        }
      }
    })()

    // 4. Retroactively mask ssd_converted_records.client_name
    const ssdConvRows = db.prepare('SELECT id, client_name, lead_id FROM ssd_converted_records').all() as { id: number; client_name: string; lead_id: string | null }[]
    const updSsdConvStmt = db.prepare('UPDATE ssd_converted_records SET client_name = ? WHERE id = ?')
    db.transaction(() => {
      for (const r of ssdConvRows) {
        const masked = maskNameForDb(r.client_name, r.lead_id)
        if (r.client_name !== masked) {
          updSsdConvStmt.run(masked, r.id)
          totalMaskedCount++
        }
      }
    })()

    // 5. Retroactively mask apps_team_entries.client_name
    const appsRows = db.prepare('SELECT id, client_name, lead_id FROM apps_team_entries').all() as { id: number; client_name: string; lead_id: string | null }[]
    const updAppsStmt = db.prepare('UPDATE apps_team_entries SET client_name = ? WHERE id = ?')
    db.transaction(() => {
      for (const r of appsRows) {
        const masked = maskNameForDb(r.client_name, r.lead_id)
        if (r.client_name !== masked) {
          updAppsStmt.run(masked, r.id)
          totalMaskedCount++
        }
      }
    })()

    // 6. Retroactively mask any client_name / veteran_name stored inside import_batches.snapshot_data
    const batchRows = db.prepare('SELECT id, snapshot_data FROM import_batches WHERE snapshot_data IS NOT NULL').all() as { id: number; snapshot_data: string }[]
    const updBatchStmt = db.prepare('UPDATE import_batches SET snapshot_data = ? WHERE id = ?')
    db.transaction(() => {
      for (const b of batchRows) {
        try {
          const parsed = JSON.parse(b.snapshot_data)
          if (Array.isArray(parsed)) {
            let changed = false
            for (const item of parsed) {
              if (item && typeof item === 'object') {
                if (item.client_name) {
                  const m = maskNameForDb(item.client_name, item.lead_id)
                  if (item.client_name !== m) {
                    item.client_name = m
                    changed = true
                  }
                }
                if (item.veteran_name) {
                  const m = maskNameForDb(item.veteran_name, item.lead_id)
                  if (item.veteran_name !== m) {
                    item.veteran_name = m
                    changed = true
                  }
                }
              }
            }
            if (changed) {
              updBatchStmt.run(JSON.stringify(parsed), b.id)
              totalMaskedCount++
            }
          }
        } catch {}
      }
    })()

    // If any historical records were masked or tables dropped, checkpoint WAL and VACUUM to purge old unreferenced pages on disk
    if (totalMaskedCount > 0) {
      db.pragma('wal_checkpoint(TRUNCATE)')
      db.exec('VACUUM')
      console.log(`[db] Retroactively anonymized ${totalMaskedCount} historical client/veteran name records and compacted SQLite database`)
    }
  } catch (e: any) {
    console.error('[db] Error during retroactive PII anonymization:', e.message)
  }

  // Seed default settings
  const defaults = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)')
  defaults.run('goal_signed_retainers', '35')
  defaults.run('goal_conversion_rate', '65')
  defaults.run('goal_avg_capd', '40')
  defaults.run('goal_signed_retainers_va', '35')
  defaults.run('goal_conversion_rate_va', '65')
  defaults.run('goal_avg_capd_va', '40')
  defaults.run('goal_converted_cases_ssd', '35')
  defaults.run('goal_conversion_rate_ssd', '65')
  defaults.run('goal_avg_capd_ssd', '40')
  defaults.run('goal_apps_filed_apps', '30')
  defaults.run('goal_conversion_rate_apps', '75')
  defaults.run('goal_converted_cases_apps', '20')
  defaults.run('apps_bonus_rate_per_converted', '25.00')

  // Standardize case-sensitivity on rep names in apps_team_entries
  try {
    db.prepare("UPDATE apps_team_entries SET rep_name = 'Estefani Cubides', rep_username = 'ecubides' WHERE LOWER(rep_name) LIKE '%estefani%'").run()
    db.prepare("UPDATE apps_team_entries SET rep_name = 'Samantha Benavides', rep_username = 'sbenavides' WHERE LOWER(rep_name) LIKE '%samantha%'").run()
    
    // Set Samantha Benavides and Estefani Cubides LOB to APPS in users and agents tables
    db.prepare("UPDATE users SET lob = 'APPS' WHERE LOWER(display_name) LIKE '%samantha%' OR LOWER(display_name) LIKE '%estefani%' OR LOWER(username) LIKE '%samantha%' OR LOWER(username) LIKE '%estefani%' OR LOWER(username) LIKE '%sbenavides%' OR LOWER(username) LIKE '%ecubides%'").run()
    db.prepare("UPDATE agents SET lob = 'APPS' WHERE LOWER(name) LIKE '%samantha%' OR LOWER(name) LIKE '%estefani%'").run()
  } catch {}

  // Clean up any QA evaluations, coaching sessions, PIP plans, and agents not in the registered regular user list
  const users = db.prepare("SELECT display_name FROM users WHERE role = 'regular'").all() as { display_name: string }[]
  const allowedAgents = users.map(u => u.display_name?.trim()).filter(Boolean)
  
  if (allowedAgents.length > 0) {
    const placeholders = allowedAgents.map(() => '?').join(',')
    db.prepare(`DELETE FROM qa_evaluations WHERE agent_name NOT IN (${placeholders})`).run(...allowedAgents)
    db.prepare(`DELETE FROM coaching_sessions WHERE agent_name NOT IN (${placeholders})`).run(...allowedAgents)
    db.prepare(`DELETE FROM pip_plans WHERE agent_name NOT IN (${placeholders})`).run(...allowedAgents)
    db.prepare(`DELETE FROM coaching_requests WHERE agent_name NOT IN (${placeholders})`).run(...allowedAgents)
    db.prepare(`DELETE FROM agents WHERE name NOT IN (${placeholders})`).run(...allowedAgents)
  }

  // Clean up any daily performance records with invalid date formats (e.g. MM/DD/YYYY)
  db.exec("DELETE FROM daily_performance WHERE date NOT LIKE '____-__-__'")

  // Auto-migrate / re-evaluate existing dialer efficiency records to the velocity standard (<=90s)
  try {
    const records = db.prepare(`SELECT id, wrap_up_time_sec, total_calls_handled, is_onboarding_rep, wrap_up_status, exception_status FROM va_dialer_efficiency_records WHERE exception_status != 'APPROVED_EXCEPTION'`).all() as any[]
    const updStmt = db.prepare(`UPDATE va_dialer_efficiency_records SET wrap_up_status = ?, avg_wrap_up_per_call_sec = ?, updated_at = datetime('now') WHERE id = ?`)
    for (const r of records) {
      const totalCalls = r.total_calls_handled || 0
      const avgWrapUp = totalCalls > 0 ? (r.wrap_up_time_sec / totalCalls) : 0
      const isOnboarding = r.is_onboarding_rep === 1
      const targetSec = isOnboarding ? 120 : 90
      const warningMaxSec = isOnboarding ? 150 : 120
      const isLowVolumeProtected = totalCalls < 15 && r.wrap_up_time_sec <= 2700

      let newStatus = 'COMPLIANT'
      if (isLowVolumeProtected) {
        newStatus = 'COMPLIANT'
      } else if (avgWrapUp > warningMaxSec) {
        newStatus = 'VIOLATION'
      } else if (avgWrapUp > targetSec) {
        newStatus = 'WARNING'
      } else {
        newStatus = 'COMPLIANT'
      }

      const avgRounded = Math.round(avgWrapUp)
      if (r.wrap_up_status !== newStatus) {
        updStmt.run(newStatus, avgRounded, r.id)
      }
    }
  } catch (e: any) {
    // Silently ignore if table does not exist yet
  }

  // Auto-heal any communication_documents with hallucinated "March 30, 2026" or mismatched memo dates
  try {
    const staleDocs = db.prepare(`
      SELECT id, created_at, content FROM communication_documents
      WHERE content LIKE '%March 30, 2026%' OR content LIKE '%March 30 2026%'
    `).all() as { id: number; created_at: string; content: string }[]

    for (const d of staleDocs) {
      const { longDate } = formatIssueDate(d.created_at)
      const healed = syncMemoHeaderDate(d.content, longDate)
      if (healed !== d.content) {
        db.prepare('UPDATE communication_documents SET content = ? WHERE id = ?').run(healed, d.id)
        console.log(`[db] Self-healed communication_document #${d.id} date to ${longDate}`)
      }
    }
  } catch (e: any) {
    // Silently ignore if table does not exist yet
  }
}

export interface UserPermissions {
  allowedLobs: ('VA' | 'SSD' | 'APPS')[]
  canManageDailyEntry: boolean
  canCopyEOD: boolean
  canViewQA: boolean
  canPerformQA: boolean
  canManageCoaching: boolean
  canViewTimeOff: boolean
  canApproveTimeOff: boolean
  canManageUsers: boolean
  canChangeSettings: boolean
}

export const DEFAULT_MASTER_PERMISSIONS: UserPermissions = {
  allowedLobs: ['VA', 'SSD', 'APPS'],
  canManageDailyEntry: true,
  canCopyEOD: true,
  canViewQA: true,
  canPerformQA: true,
  canManageCoaching: true,
  canViewTimeOff: true,
  canApproveTimeOff: true,
  canManageUsers: true,
  canChangeSettings: true,
}

export const DEFAULT_QA_PERMISSIONS: UserPermissions = {
  allowedLobs: ['VA', 'SSD'],
  canManageDailyEntry: false,
  canCopyEOD: false,
  canViewQA: true,
  canPerformQA: true,
  canManageCoaching: true,
  canViewTimeOff: true,
  canApproveTimeOff: false,
  canManageUsers: false,
  canChangeSettings: false,
}

export const DEFAULT_REGULAR_PERMISSIONS: UserPermissions = {
  allowedLobs: ['VA', 'SSD', 'APPS'],
  canManageDailyEntry: false,
  canCopyEOD: false,
  canViewQA: false,
  canPerformQA: false,
  canManageCoaching: false,
  canViewTimeOff: false,
  canApproveTimeOff: false,
  canManageUsers: false,
  canChangeSettings: false,
}

export function parseUserPermissions(role: string, permissionsJson?: string | null): UserPermissions {
  if (role === 'master' || role === 'superadmin') {
    return DEFAULT_MASTER_PERMISSIONS
  }
  if (role === 'qa') {
    return DEFAULT_QA_PERMISSIONS
  }
  if (role === 'regular') {
    return DEFAULT_REGULAR_PERMISSIONS
  }
  if (permissionsJson) {
    try {
      const parsed = JSON.parse(permissionsJson)
      return {
        allowedLobs: Array.isArray(parsed.allowedLobs) && parsed.allowedLobs.length > 0 ? parsed.allowedLobs : ['VA', 'SSD'],
        canManageDailyEntry: parsed.canManageDailyEntry !== undefined ? Boolean(parsed.canManageDailyEntry) : true,
        canCopyEOD: parsed.canCopyEOD !== undefined ? Boolean(parsed.canCopyEOD) : true,
        canViewQA: parsed.canViewQA !== undefined ? Boolean(parsed.canViewQA) : true,
        canPerformQA: parsed.canPerformQA !== undefined ? Boolean(parsed.canPerformQA) : true,
        canManageCoaching: parsed.canManageCoaching !== undefined ? Boolean(parsed.canManageCoaching) : true,
        canViewTimeOff: parsed.canViewTimeOff !== undefined ? Boolean(parsed.canViewTimeOff) : true,
        canApproveTimeOff: parsed.canApproveTimeOff !== undefined ? Boolean(parsed.canApproveTimeOff) : true,
        canManageUsers: Boolean(parsed.canManageUsers),
        canChangeSettings: Boolean(parsed.canChangeSettings),
      }
    } catch {
      // Fallback
    }
  }
  return {
    allowedLobs: ['VA', 'SSD'],
    canManageDailyEntry: true,
    canCopyEOD: true,
    canViewQA: true,
    canPerformQA: true,
    canManageCoaching: true,
    canViewTimeOff: true,
    canApproveTimeOff: true,
    canManageUsers: false,
    canChangeSettings: false,
  }
}

export default getDb
