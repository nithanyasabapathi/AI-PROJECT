import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'busmind.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('student', 'admin', 'driver')),
      full_name TEXT NOT NULL,
      phone TEXT,
      avatar_url TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admins (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      employee_id TEXT UNIQUE NOT NULL,
      designation TEXT NOT NULL DEFAULT 'Transport Officer',
      department TEXT NOT NULL DEFAULT 'Transport & Logistics',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS drivers (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      license_number TEXT UNIQUE NOT NULL,
      license_expiry TEXT NOT NULL,
      experience_years INTEGER NOT NULL DEFAULT 0 CHECK (experience_years >= 0),
      emergency_contact TEXT,
      status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'on_trip', 'off_duty')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS buses (
      id TEXT PRIMARY KEY,
      bus_number TEXT UNIQUE NOT NULL,
      registration_number TEXT UNIQUE NOT NULL,
      capacity INTEGER NOT NULL CHECK (capacity > 0),
      driver_id TEXT REFERENCES drivers(id) ON DELETE SET NULL,
      model TEXT,
      is_available INTEGER NOT NULL DEFAULT 1,
      current_status TEXT NOT NULL DEFAULT 'parked' CHECK (current_status IN ('parked', 'on_route', 'delayed', 'breakdown', 'maintenance')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS routes (
      id TEXT PRIMARY KEY,
      route_code TEXT UNIQUE NOT NULL,
      route_name TEXT NOT NULL,
      origin TEXT NOT NULL,
      destination TEXT NOT NULL DEFAULT 'Rathinam Technical Campus, Eachanari',
      morning_departure TEXT NOT NULL,
      evening_departure TEXT NOT NULL,
      estimated_duration_mins INTEGER NOT NULL DEFAULT 45,
      distance_km REAL NOT NULL DEFAULT 15.0,
      assigned_bus_id TEXT REFERENCES buses(id) ON DELETE SET NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS route_stops (
      id TEXT PRIMARY KEY,
      route_id TEXT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
      stop_name TEXT NOT NULL,
      stop_order INTEGER NOT NULL CHECK (stop_order >= 1),
      pickup_time TEXT NOT NULL,
      drop_time TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      UNIQUE(route_id, stop_order)
    );

    CREATE TABLE IF NOT EXISTS students (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      register_number TEXT UNIQUE NOT NULL,
      department TEXT NOT NULL,
      year_of_study INTEGER NOT NULL CHECK (year_of_study BETWEEN 1 AND 5),
      bus_card_number TEXT UNIQUE,
      bus_card_status TEXT NOT NULL DEFAULT 'active' CHECK (bus_card_status IN ('active', 'pending', 'suspended', 'expired')),
      bus_card_valid_until TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS student_bus_assignments (
      id TEXT PRIMARY KEY,
      student_id TEXT UNIQUE NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      bus_id TEXT REFERENCES buses(id) ON DELETE SET NULL,
      route_id TEXT REFERENCES routes(id) ON DELETE SET NULL,
      boarding_stop_id TEXT REFERENCES route_stops(id) ON DELETE SET NULL,
      academic_year TEXT NOT NULL DEFAULT '2026-2027',
      assigned_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS qr_sessions (
      id TEXT PRIMARY KEY,
      bus_id TEXT NOT NULL REFERENCES buses(id) ON DELETE CASCADE,
      route_id TEXT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
      driver_id TEXT REFERENCES drivers(id) ON DELETE SET NULL,
      token TEXT UNIQUE NOT NULL,
      trip_type TEXT NOT NULL DEFAULT 'morning' CHECK (trip_type IN ('morning', 'evening')),
      session_date TEXT NOT NULL DEFAULT (date('now')),
      expires_at TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      bus_id TEXT NOT NULL REFERENCES buses(id) ON DELETE CASCADE,
      route_id TEXT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
      qr_session_id TEXT REFERENCES qr_sessions(id) ON DELETE SET NULL,
      attendance_date TEXT NOT NULL,
      trip_type TEXT NOT NULL DEFAULT 'morning' CHECK (trip_type IN ('morning', 'evening')),
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PRESENT', 'ABSENT')),
      scanned_at TEXT,
      UNIQUE(student_id, attendance_date, trip_type)
    );

    CREATE TABLE IF NOT EXISTS bus_fees (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      academic_year TEXT NOT NULL DEFAULT '2026-2027',
      total_fee REAL NOT NULL CHECK (total_fee >= 0),
      amount_paid REAL NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PAID', 'PARTIAL', 'PENDING', 'OVERDUE')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, academic_year)
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      bus_fee_id TEXT NOT NULL REFERENCES bus_fees(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      amount REAL NOT NULL CHECK (amount > 0),
      payment_method TEXT NOT NULL CHECK (payment_method IN ('UPI', 'CARD', 'NET_BANKING', 'CASH', 'CHALLAN')),
      transaction_ref TEXT UNIQUE NOT NULL,
      receipt_number TEXT UNIQUE NOT NULL,
      recorded_by TEXT REFERENCES admins(id) ON DELETE SET NULL,
      paid_at TEXT NOT NULL DEFAULT (datetime('now')),
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS bus_locations (
      id TEXT PRIMARY KEY,
      bus_id TEXT NOT NULL REFERENCES buses(id) ON DELETE CASCADE,
      driver_id TEXT NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      speed_kmh REAL DEFAULT 0,
      eta_minutes INTEGER,
      trip_active INTEGER NOT NULL DEFAULT 1,
      is_simulated INTEGER NOT NULL DEFAULT 0,
      recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
      target_type TEXT NOT NULL DEFAULT 'all' CHECK (target_type IN ('all', 'route', 'bus', 'drivers')),
      target_id TEXT,
      created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general' CHECK (category IN ('delay', 'route_change', 'arrival', 'fee', 'attendance', 'announcement', 'breakdown', 'general')),
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_students_reg ON students(register_number);
    CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(attendance_date);
    CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance(student_id);
    CREATE INDEX IF NOT EXISTS idx_bus_locations_bus ON bus_locations(bus_id, recorded_at);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
    CREATE INDEX IF NOT EXISTS idx_qr_sessions_token ON qr_sessions(token);
  `);

  // Migrate existing attendance table if trip_type column is missing
  const attCols = db.prepare('PRAGMA table_info(attendance)').all() as { name: string }[];
  if (!attCols.some((c) => c.name === 'trip_type')) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      CREATE TABLE attendance_new (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        bus_id TEXT NOT NULL REFERENCES buses(id) ON DELETE CASCADE,
        route_id TEXT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
        qr_session_id TEXT REFERENCES qr_sessions(id) ON DELETE SET NULL,
        attendance_date TEXT NOT NULL,
        trip_type TEXT NOT NULL DEFAULT 'morning' CHECK (trip_type IN ('morning', 'evening')),
        status TEXT NOT NULL DEFAULT 'PRESENT' CHECK (status IN ('PRESENT', 'ABSENT')),
        scanned_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(student_id, attendance_date, trip_type)
      );
      INSERT INTO attendance_new (id, student_id, bus_id, route_id, qr_session_id, attendance_date, trip_type, status, scanned_at)
      SELECT id, student_id, bus_id, route_id, qr_session_id, attendance_date, 'morning', status, scanned_at FROM attendance;
      DROP TABLE attendance;
      ALTER TABLE attendance_new RENAME TO attendance;
      CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(attendance_date);
      CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance(student_id);
      PRAGMA foreign_keys = ON;
    `);
  }

  // Migrate qr_sessions if session_date is missing or driver_id is NOT NULL
  const qrCols = db.prepare('PRAGMA table_info(qr_sessions)').all() as { name: string }[];
  if (!qrCols.some((c) => c.name === 'session_date')) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      CREATE TABLE qr_sessions_new (
        id TEXT PRIMARY KEY,
        bus_id TEXT NOT NULL REFERENCES buses(id) ON DELETE CASCADE,
        route_id TEXT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
        driver_id TEXT REFERENCES drivers(id) ON DELETE SET NULL,
        token TEXT UNIQUE NOT NULL,
        trip_type TEXT NOT NULL DEFAULT 'morning' CHECK (trip_type IN ('morning', 'evening')),
        session_date TEXT NOT NULL DEFAULT (date('now')),
        expires_at TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO qr_sessions_new (id, bus_id, route_id, driver_id, token, trip_type, session_date, expires_at, is_active, created_at)
      SELECT id, bus_id, route_id, driver_id, token, trip_type, date(created_at), expires_at, is_active, created_at FROM qr_sessions;
      DROP TABLE qr_sessions;
      ALTER TABLE qr_sessions_new RENAME TO qr_sessions;
      CREATE INDEX IF NOT EXISTS idx_qr_sessions_token ON qr_sessions(token);
      PRAGMA foreign_keys = ON;
    `);
  }

  // Ensure attendance supports PENDING status
  const attSchema = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='attendance'").get() as
    | { sql: string }
    | undefined;
  if (attSchema && !attSchema.sql.includes("'PENDING'")) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      CREATE TABLE attendance_new (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        bus_id TEXT NOT NULL REFERENCES buses(id) ON DELETE CASCADE,
        route_id TEXT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
        qr_session_id TEXT REFERENCES qr_sessions(id) ON DELETE SET NULL,
        attendance_date TEXT NOT NULL,
        trip_type TEXT NOT NULL DEFAULT 'morning' CHECK (trip_type IN ('morning', 'evening')),
        status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PRESENT', 'ABSENT')),
        scanned_at TEXT,
        UNIQUE(student_id, attendance_date, trip_type)
      );
      INSERT INTO attendance_new (id, student_id, bus_id, route_id, qr_session_id, attendance_date, trip_type, status, scanned_at)
      SELECT id, student_id, bus_id, route_id, qr_session_id, attendance_date, trip_type, status, scanned_at FROM attendance;
      DROP TABLE attendance;
      ALTER TABLE attendance_new RENAME TO attendance;
      CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(attendance_date);
      CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance(student_id);
      PRAGMA foreign_keys = ON;
    `);
  }
}

