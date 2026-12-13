import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import crypto from 'crypto';
import { db } from '../db.js';
import { requireAuth, requireRole, logAudit, type AuthRequest } from '../middleware/auth.js';
import { broadcastEvent } from '../realtime.js';
import { resolveTripStatus } from '../lib/attendanceStatus.js';

export const adminRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

adminRouter.use(requireAuth, requireRole('admin'));

// ---------------------------------------------------------------------------
// DASHBOARD ANALYTICS & CHARTS
// ---------------------------------------------------------------------------
adminRouter.get('/dashboard', (req, res) => {
  const fromDate = typeof req.query.from === 'string' ? req.query.from : null;
  const toDate = typeof req.query.to === 'string' ? req.query.to : null;

  const totalStudents = (db.prepare('SELECT COUNT(*) as c FROM students').get() as { c: number }).c;
  const totalBuses = (db.prepare('SELECT COUNT(*) as c FROM buses').get() as { c: number }).c;
  const activeRoutes = (db.prepare('SELECT COUNT(*) as c FROM routes WHERE is_active = 1').get() as { c: number }).c;
  const presentToday = (
    db.prepare("SELECT COUNT(DISTINCT student_id) as c FROM attendance WHERE attendance_date = date('now') AND status = 'PRESENT'").get() as {
      c: number;
    }
  ).c;
  const absentToday = Math.max(0, totalStudents - presentToday);

  const feeSummary = db
    .prepare(
      `SELECT COALESCE(SUM(total_fee), 0) as totalFee,
              COALESCE(SUM(amount_paid), 0) as totalCollected
       FROM bus_fees`
    )
    .get() as { totalFee: number; totalCollected: number };

  const pendingFees = Math.max(0, feeSummary.totalFee - feeSummary.totalCollected);

  const busOccupancy = db
    .prepare(
      `SELECT b.id, b.bus_number as busNumber, b.capacity, b.current_status as status,
              COUNT(a.student_id) as assignedCount
       FROM buses b
       LEFT JOIN student_bus_assignments a ON a.bus_id = b.id
       GROUP BY b.id
       ORDER BY b.bus_number ASC`
    )
    .all();

  const routeWiseCounts = db
    .prepare(
      `SELECT r.route_code as routeCode, r.route_name as routeName, COUNT(a.student_id) as studentCount
       FROM routes r
       LEFT JOIN student_bus_assignments a ON a.route_id = r.id
       GROUP BY r.id
       ORDER BY r.route_code ASC`
    )
    .all();

  // Daily attendance (last 14 days or date range)
  let dailyAttendanceQuery = `
    SELECT attendance_date as date,
           SUM(CASE WHEN status = 'PRESENT' THEN 1 ELSE 0 END) as present
    FROM attendance
  `;
  const params: string[] = [];
  if (fromDate && toDate) {
    dailyAttendanceQuery += ' WHERE attendance_date BETWEEN ? AND ? ';
    params.push(fromDate, toDate);
  }
  dailyAttendanceQuery += ' GROUP BY attendance_date ORDER BY attendance_date ASC LIMIT 30';
  const dailyRaw = db.prepare(dailyAttendanceQuery).all(...params) as { date: string; present: number }[];
  const dailyAttendanceChart = dailyRaw.map((d) => ({
    date: d.date,
    present: d.present,
    absent: Math.max(0, totalStudents - d.present),
  }));

  // Monthly attendance summary
  const monthlyAttendanceChart = db
    .prepare(
      `SELECT strftime('%Y-%m', attendance_date) as month,
              COUNT(*) as presentCount
       FROM attendance
       WHERE status = 'PRESENT'
       GROUP BY month
       ORDER BY month ASC
       LIMIT 12`
    )
    .all();

  // Fee breakdown by status
  const feeStatusChart = db
    .prepare(
      `SELECT status, COUNT(*) as count, COALESCE(SUM(total_fee - amount_paid), 0) as pendingAmount, COALESCE(SUM(amount_paid), 0) as paidAmount
       FROM bus_fees
       GROUP BY status`
    )
    .all();

  const auditLogs = db
    .prepare(
      `SELECT al.*, u.full_name as actor_name
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_user_id
       ORDER BY al.created_at DESC LIMIT 20`
    )
    .all();

  const demoCount = (db.prepare('SELECT COUNT(*) as c FROM students WHERE is_demo = 1').get() as { c: number }).c;

  res.json({
    metrics: {
      totalStudents,
      totalBuses,
      activeRoutes,
      presentToday,
      absentToday,
      totalCollection: feeSummary.totalCollected,
      pendingFees,
      demoCount,
    },
    charts: {
      busOccupancy,
      routeWiseCounts,
      dailyAttendanceChart,
      monthlyAttendanceChart,
      feeStatusChart,
    },
    auditLogs,
  });
});

// ---------------------------------------------------------------------------
// STUDENT MANAGEMENT
// ---------------------------------------------------------------------------
adminRouter.get('/students', (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const routeId = typeof req.query.routeId === 'string' ? req.query.routeId : '';

  let sql = `
    SELECT s.id, s.user_id, s.register_number, s.department, s.year_of_study,
           s.bus_card_number, s.bus_card_status, s.bus_card_valid_until, s.is_demo,
           u.full_name, u.email, u.phone, u.avatar_url,
           a.bus_id, a.route_id, a.boarding_stop_id,
           b.bus_number, r.route_code, r.route_name, rs.stop_name,
           bf.total_fee, bf.amount_paid, bf.status as fee_status, bf.due_date
    FROM students s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN student_bus_assignments a ON a.student_id = s.id
    LEFT JOIN buses b ON b.id = a.bus_id
    LEFT JOIN routes r ON r.id = a.route_id
    LEFT JOIN route_stops rs ON rs.id = a.boarding_stop_id
    LEFT JOIN bus_fees bf ON bf.student_id = s.id
    WHERE 1=1
  `;
  const params: string[] = [];
  if (search) {
    sql += ' AND (s.register_number LIKE ? OR u.full_name LIKE ? OR u.email LIKE ? OR s.department LIKE ?)';
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (routeId) {
    sql += ' AND a.route_id = ?';
    params.push(routeId);
  }
  sql += ' ORDER BY s.register_number ASC';

  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  res.json(
    rows.map((r) => ({
      ...r,
      pending_amount: Math.max(0, Number(r.total_fee || 0) - Number(r.amount_paid || 0)),
    }))
  );
});

const studentUpsertSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().optional(),
  registerNumber: z.string().min(4),
  department: z.string().min(2),
  yearOfStudy: z.number().int().min(1).max(5),
  busId: z.string().nullable().optional(),
  routeId: z.string().nullable().optional(),
  boardingStopId: z.string().nullable().optional(),
  totalFee: z.number().min(0).optional(),
  dueDate: z.string().optional(),
  password: z.string().min(6).optional(),
});

adminRouter.post('/students', (req: AuthRequest, res) => {
  const parsed = studentUpsertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid student data' });
    return;
  }
  const d = parsed.data;
  const userId = uuidv4();
  const studentId = uuidv4();
  const hash = bcrypt.hashSync(d.password || 'Student@123', 10);

  try {
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO users (id, email, password_hash, role, full_name, phone, avatar_url)
         VALUES (?, ?, ?, 'student', ?, ?, ?)`
      ).run(
        userId,
        d.email.trim(),
        hash,
        d.fullName.trim(),
        d.phone || null,
        `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(d.fullName)}&backgroundColor=294c8c`
      );

      db.prepare(
        `INSERT INTO students (id, user_id, register_number, department, year_of_study, bus_card_number, bus_card_status, bus_card_valid_until, is_demo)
         VALUES (?, ?, ?, ?, ?, ?, 'active', '2027-05-31', 0)`
      ).run(
        studentId,
        userId,
        d.registerNumber.trim(),
        d.department.trim(),
        d.yearOfStudy,
        `RTC-PASS-${d.registerNumber.slice(-6)}`
      );

      db.prepare(
        `INSERT INTO student_bus_assignments (id, student_id, bus_id, route_id, boarding_stop_id, academic_year)
         VALUES (?, ?, ?, ?, ?, '2026-2027')`
      ).run(uuidv4(), studentId, d.busId || null, d.routeId || null, d.boardingStopId || null);

      db.prepare(
        `INSERT INTO bus_fees (id, student_id, academic_year, total_fee, amount_paid, due_date, status)
         VALUES (?, ?, '2026-2027', ?, 0, ?, 'PENDING')`
      ).run(uuidv4(), studentId, d.totalFee ?? 24000, d.dueDate || '2026-12-31');
    });
    tx();

    logAudit(req.user!.userId, 'admin', 'CREATE_STUDENT', 'student', studentId, {
      registerNumber: d.registerNumber,
    });
    res.status(201).json({ id: studentId, message: 'Student created successfully' });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to create student';
    res.status(400).json({ error: msg.includes('UNIQUE') ? 'Email or Register Number already exists' : msg });
  }
});

adminRouter.put('/students/:id', (req: AuthRequest, res) => {
  const parsed = studentUpsertSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid update payload' });
    return;
  }
  const d = parsed.data;
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(req.params.id) as
    | { id: string; user_id: string }
    | undefined;
  if (!student) {
    res.status(404).json({ error: 'Student not found' });
    return;
  }

  const tx = db.transaction(() => {
    if (d.fullName || d.email || d.phone !== undefined) {
      db.prepare(
        `UPDATE users SET full_name = COALESCE(?, full_name), email = COALESCE(?, email), phone = COALESCE(?, phone), updated_at = datetime('now') WHERE id = ?`
      ).run(d.fullName || null, d.email || null, d.phone ?? null, student.user_id);
    }

    if (d.registerNumber || d.department || d.yearOfStudy) {
      db.prepare(
        `UPDATE students SET register_number = COALESCE(?, register_number), department = COALESCE(?, department), year_of_study = COALESCE(?, year_of_study) WHERE id = ?`
      ).run(d.registerNumber || null, d.department || null, d.yearOfStudy ?? null, student.id);
    }

    if (d.busId !== undefined || d.routeId !== undefined || d.boardingStopId !== undefined) {
      db.prepare(
        `UPDATE student_bus_assignments SET bus_id = ?, route_id = ?, boarding_stop_id = ?, assigned_at = datetime('now') WHERE student_id = ?`
      ).run(d.busId ?? null, d.routeId ?? null, d.boardingStopId ?? null, student.id);
    }
  });
  tx();

  logAudit(req.user!.userId, 'admin', 'UPDATE_STUDENT', 'student', student.id);
  res.json({ success: true, message: 'Student updated' });
});

adminRouter.delete('/students/:id', (req: AuthRequest, res) => {
  const student = db.prepare('SELECT user_id, register_number FROM students WHERE id = ?').get(req.params.id) as
    | { user_id: string; register_number: string }
    | undefined;
  if (!student) {
    res.status(404).json({ error: 'Student not found' });
    return;
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(student.user_id);
  logAudit(req.user!.userId, 'admin', 'DELETE_STUDENT', 'student', String(req.params.id), {
    registerNumber: student.register_number,
  });
  res.json({ success: true });
});

adminRouter.post('/students/csv', upload.single('file'), (req: AuthRequest, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'CSV file is required' });
    return;
  }

  try {
    const records = parse(req.file.buffer.toString('utf-8'), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as Record<string, string>[];

    const defaultHash = bcrypt.hashSync('Student@123', 10);
    let inserted = 0;
    const errors: string[] = [];

    const tx = db.transaction(() => {
      for (const row of records) {
        const reg = row.register_number || row.registerNumber;
        const name = row.full_name || row.fullName || row.name;
        const email = row.email || `${reg}@rathinam.in`;
        const dept = row.department || 'CSE';
        const year = Number(row.year_of_study || row.year || 1);
        const totalFee = Number(row.total_fee || row.fee || 24000);

        if (!reg || !name) {
          errors.push(`Skipped row missing register_number or full_name`);
          continue;
        }

        const existing = db
          .prepare('SELECT id FROM students WHERE register_number = ?')
          .get(reg);
        if (existing) {
          errors.push(`Duplicate register_number ${reg}`);
          continue;
        }

        const uId = uuidv4();
        const sId = uuidv4();

        const busRow = row.bus_number
          ? (db.prepare('SELECT id FROM buses WHERE bus_number = ?').get(row.bus_number) as { id: string } | undefined)
          : undefined;
        const routeRow = row.route_code
          ? (db.prepare('SELECT id FROM routes WHERE route_code = ?').get(row.route_code) as { id: string } | undefined)
          : undefined;

        db.prepare(
          `INSERT INTO users (id, email, password_hash, role, full_name, phone) VALUES (?, ?, ?, 'student', ?, ?)`
        ).run(uId, email, defaultHash, name, row.phone || null);

        db.prepare(
          `INSERT INTO students (id, user_id, register_number, department, year_of_study, bus_card_number, bus_card_status, bus_card_valid_until, is_demo)
           VALUES (?, ?, ?, ?, ?, ?, 'active', '2027-05-31', 0)`
        ).run(sId, uId, reg, dept, year, `RTC-PASS-${reg.slice(-6)}`);

        db.prepare(
          `INSERT INTO student_bus_assignments (id, student_id, bus_id, route_id, academic_year)
           VALUES (?, ?, ?, ?, '2026-2027')`
        ).run(uuidv4(), sId, busRow?.id || null, routeRow?.id || null);

        db.prepare(
          `INSERT INTO bus_fees (id, student_id, academic_year, total_fee, amount_paid, due_date, status)
           VALUES (?, ?, '2026-2027', ?, 0, '2026-12-31', 'PENDING')`
        ).run(uuidv4(), sId, totalFee);

        inserted++;
      }
    });
    tx();

    logAudit(req.user!.userId, 'admin', 'CSV_IMPORT_STUDENTS', 'student', null, { inserted, errors: errors.length });
    res.json({ inserted, errors });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to parse CSV' });
  }
});

// ---------------------------------------------------------------------------
// BUS & DRIVER MANAGEMENT
// ---------------------------------------------------------------------------
adminRouter.get('/drivers', (_req, res) => {
  const drivers = db
    .prepare(
      `SELECT d.*, u.full_name, u.email, u.phone
       FROM drivers d
       JOIN users u ON u.id = d.user_id
       ORDER BY u.full_name ASC`
    )
    .all();
  res.json(drivers);
});

adminRouter.get('/buses', (_req, res) => {
  const buses = db
    .prepare(
      `SELECT b.*, u.full_name as driver_name, u.phone as driver_phone, d.license_number,
              r.id as route_id, r.route_code, r.route_name,
              (SELECT COUNT(*) FROM student_bus_assignments a WHERE a.bus_id = b.id) as assigned_students
       FROM buses b
       LEFT JOIN drivers d ON d.id = b.driver_id
       LEFT JOIN users u ON u.id = d.user_id
       LEFT JOIN routes r ON r.assigned_bus_id = b.id
       ORDER BY b.bus_number ASC`
    )
    .all();
  res.json(buses);
});

const busSchema = z.object({
  busNumber: z.string().min(2),
  registrationNumber: z.string().min(4),
  capacity: z.number().int().min(10).max(100),
  driverId: z.string().nullable().optional(),
  model: z.string().optional(),
  isAvailable: z.boolean().optional(),
  currentStatus: z.enum(['parked', 'on_route', 'delayed', 'breakdown', 'maintenance']).optional(),
});

adminRouter.post('/buses', (req: AuthRequest, res) => {
  const parsed = busSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid bus details' });
    return;
  }
  const d = parsed.data;
  const id = uuidv4();
  try {
    db.prepare(
      `INSERT INTO buses (id, bus_number, registration_number, capacity, driver_id, model, is_available, current_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      d.busNumber.trim(),
      d.registrationNumber.trim(),
      d.capacity,
      d.driverId || null,
      d.model || null,
      d.isAvailable === false ? 0 : 1,
      d.currentStatus || 'parked'
    );
    logAudit(req.user!.userId, 'admin', 'CREATE_BUS', 'bus', id, { busNumber: d.busNumber });
    res.status(201).json({ id });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Duplicate bus number or registration' });
  }
});

adminRouter.put('/buses/:id', (req: AuthRequest, res) => {
  const parsed = busSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid bus update payload' });
    return;
  }
  const d = parsed.data;
  db.prepare(
    `UPDATE buses
     SET bus_number = COALESCE(?, bus_number),
         registration_number = COALESCE(?, registration_number),
         capacity = COALESCE(?, capacity),
         driver_id = ?,
         model = COALESCE(?, model),
         is_available = COALESCE(?, is_available),
         current_status = COALESCE(?, current_status),
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    d.busNumber || null,
    d.registrationNumber || null,
    d.capacity ?? null,
    d.driverId === undefined ? null : d.driverId,
    d.model ?? null,
    d.isAvailable === undefined ? null : d.isAvailable ? 1 : 0,
    d.currentStatus || null,
    req.params.id
  );
  logAudit(req.user!.userId, 'admin', 'UPDATE_BUS', 'bus', String(req.params.id));
  res.json({ success: true });
});

adminRouter.delete('/buses/:id', (req: AuthRequest, res) => {
  db.prepare('DELETE FROM buses WHERE id = ?').run(req.params.id);
  logAudit(req.user!.userId, 'admin', 'DELETE_BUS', 'bus', String(req.params.id));
  res.json({ success: true });
});

// ---------------------------------------------------------------------------
// ROUTE & STOPS MANAGEMENT
// ---------------------------------------------------------------------------
adminRouter.get('/routes', (_req, res) => {
  const routes = db
    .prepare(
      `SELECT r.*, b.bus_number, b.registration_number,
              (SELECT COUNT(*) FROM student_bus_assignments a WHERE a.route_id = r.id) as student_count
       FROM routes r
       LEFT JOIN buses b ON b.id = r.assigned_bus_id
       ORDER BY r.route_code ASC`
    )
    .all() as Record<string, unknown>[];

  const stopsStmt = db.prepare('SELECT * FROM route_stops WHERE route_id = ? ORDER BY stop_order ASC');
  res.json(
    routes.map((r) => ({
      ...r,
      stops: stopsStmt.all(r.id),
    }))
  );
});

const routeSchema = z.object({
  routeCode: z.string().min(2),
  routeName: z.string().min(3),
  origin: z.string().min(2),
  morningDeparture: z.string().min(4),
  eveningDeparture: z.string().min(4),
  estimatedDurationMins: z.number().int().min(5).optional(),
  distanceKm: z.number().min(1).optional(),
  assignedBusId: z.string().nullable().optional(),
});

adminRouter.post('/routes', (req: AuthRequest, res) => {
  const parsed = routeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid route data' });
    return;
  }
  const d = parsed.data;
  const id = uuidv4();
  try {
    db.prepare(
      `INSERT INTO routes (id, route_code, route_name, origin, morning_departure, evening_departure, estimated_duration_mins, distance_km, assigned_bus_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      d.routeCode.trim(),
      d.routeName.trim(),
      d.origin.trim(),
      d.morningDeparture,
      d.eveningDeparture,
      d.estimatedDurationMins ?? 45,
      d.distanceKm ?? 15,
      d.assignedBusId || null
    );
    logAudit(req.user!.userId, 'admin', 'CREATE_ROUTE', 'route', id, { routeCode: d.routeCode });
    res.status(201).json({ id });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create route' });
  }
});

adminRouter.put('/routes/:id', (req: AuthRequest, res) => {
  const parsed = routeSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid route update' });
    return;
  }
  const d = parsed.data;
  db.prepare(
    `UPDATE routes
     SET route_code = COALESCE(?, route_code),
         route_name = COALESCE(?, route_name),
         origin = COALESCE(?, origin),
         morning_departure = COALESCE(?, morning_departure),
         evening_departure = COALESCE(?, evening_departure),
         estimated_duration_mins = COALESCE(?, estimated_duration_mins),
         distance_km = COALESCE(?, distance_km),
         assigned_bus_id = ?
     WHERE id = ?`
  ).run(
    d.routeCode || null,
    d.routeName || null,
    d.origin || null,
    d.morningDeparture || null,
    d.eveningDeparture || null,
    d.estimatedDurationMins ?? null,
    d.distanceKm ?? null,
    d.assignedBusId ?? null,
    req.params.id
  );
  res.json({ success: true });
});

adminRouter.delete('/routes/:id', (req: AuthRequest, res) => {
  db.prepare('DELETE FROM routes WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

const stopSchema = z.object({
  stopName: z.string().min(2),
  stopOrder: z.number().int().min(1),
  pickupTime: z.string().min(4),
  dropTime: z.string().min(4),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

adminRouter.post('/routes/:id/stops', (req, res) => {
  const parsed = stopSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid stop details' });
    return;
  }
  const d = parsed.data;
  const id = uuidv4();
  try {
    db.prepare(
      `INSERT INTO route_stops (id, route_id, stop_name, stop_order, pickup_time, drop_time, latitude, longitude)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, req.params.id, d.stopName, d.stopOrder, d.pickupTime, d.dropTime, d.latitude, d.longitude);
    res.status(201).json({ id });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Stop order already exists on route' });
  }
});

adminRouter.delete('/stops/:stopId', (req, res) => {
  db.prepare('DELETE FROM route_stops WHERE id = ?').run(req.params.stopId);
  res.json({ success: true });
});

// ---------------------------------------------------------------------------
// ATTENDANCE MANAGEMENT, QR SESSION CONTROL & EXPORT
// ---------------------------------------------------------------------------
adminRouter.get('/qr/active', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT q.*, b.bus_number, r.route_code, r.route_name
       FROM qr_sessions q
       JOIN buses b ON b.id = q.bus_id
       JOIN routes r ON r.id = q.route_id
       WHERE q.is_active = 1 AND q.expires_at > datetime('now')
       ORDER BY q.created_at DESC`
    )
    .all();
  res.json(rows);
});

adminRouter.post('/qr/generate', (req: AuthRequest, res) => {
  const busId = String(req.body?.busId || '');
  const tripType = req.body?.tripType === 'evening' ? 'evening' : 'morning';
  if (!busId) {
    res.status(400).json({ error: 'busId is required' });
    return;
  }

  const bus = db.prepare('SELECT * FROM buses WHERE id = ?').get(busId) as
    | { id: string; bus_number: string; driver_id: string | null }
    | undefined;
  const route = db.prepare('SELECT * FROM routes WHERE assigned_bus_id = ?').get(busId) as
    | { id: string; route_code: string }
    | undefined;

  if (!bus || !route) {
    res.status(400).json({ error: 'Selected bus must be assigned to an active route' });
    return;
  }

  db.prepare('UPDATE qr_sessions SET is_active = 0 WHERE bus_id = ? AND trip_type = ?').run(bus.id, tripType);

  const token = `BUSMIND-${bus.bus_number}-${tripType.toUpperCase()}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const sessionDate = new Date().toISOString().slice(0, 10);
  const id = uuidv4();

  db.prepare(
    `INSERT INTO qr_sessions (id, bus_id, route_id, driver_id, token, trip_type, session_date, expires_at, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
  ).run(id, bus.id, route.id, bus.driver_id || null, token, tripType, sessionDate, expiresAt);

  logAudit(req.user!.userId, 'admin', 'GENERATE_QR', 'qr_session', id, {
    busNumber: bus.bus_number,
    tripType,
  });
  broadcastEvent('qr_generated', { busId: bus.id, tripType, expiresAt });

  res.json({
    id,
    token,
    tripType,
    sessionDate,
    expiresAt,
    busId: bus.id,
    routeId: route.id,
    busNumber: bus.bus_number,
    routeCode: route.route_code,
  });
});

adminRouter.post('/qr/close', (req: AuthRequest, res) => {
  const busId = String(req.body?.busId || '');
  const tripType = req.body?.tripType === 'evening' ? 'evening' : req.body?.tripType === 'morning' ? 'morning' : null;
  if (!busId) {
    res.status(400).json({ error: 'busId is required' });
    return;
  }

  if (tripType) {
    db.prepare('UPDATE qr_sessions SET is_active = 0 WHERE bus_id = ? AND trip_type = ? AND is_active = 1').run(
      busId,
      tripType
    );
  } else {
    db.prepare('UPDATE qr_sessions SET is_active = 0 WHERE bus_id = ? AND is_active = 1').run(busId);
  }

  logAudit(req.user!.userId, 'admin', 'CLOSE_QR_SESSION', 'qr_session', busId, { tripType });
  broadcastEvent('qr_closed', { busId, tripType });
  res.json({ success: true, message: 'QR session closed. Unscanned students are now marked ABSENT.' });
});

adminRouter.get('/attendance', (req, res) => {
  const date = typeof req.query.date === 'string' && req.query.date ? req.query.date : new Date().toISOString().slice(0, 10);
  const routeId = typeof req.query.routeId === 'string' ? req.query.routeId : '';
  const busId = typeof req.query.busId === 'string' ? req.query.busId : '';
  const tripFilter = typeof req.query.tripType === 'string' ? req.query.tripType : 'all';
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

  let sql = `
    SELECT s.id as student_id, s.register_number, s.department, s.year_of_study,
           u.full_name, a.bus_id, b.bus_number, r.id as route_id, r.route_code, r.route_name, rs.stop_name
    FROM students s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN student_bus_assignments a ON a.student_id = s.id
    LEFT JOIN buses b ON b.id = a.bus_id
    LEFT JOIN routes r ON r.id = a.route_id
    LEFT JOIN route_stops rs ON rs.id = a.boarding_stop_id
    WHERE 1=1
  `;
  const params: string[] = [];

  if (routeId) {
    sql += ' AND a.route_id = ?';
    params.push(routeId);
  }
  if (busId) {
    sql += ' AND a.bus_id = ?';
    params.push(busId);
  }
  if (search) {
    sql += ' AND (s.register_number LIKE ? OR u.full_name LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }
  sql += ' ORDER BY s.register_number ASC';

  const students = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  const enriched = students
    .map((st) => {
      const m = resolveTripStatus(String(st.student_id), st.bus_id ? String(st.bus_id) : null, date, 'morning');
      const e = resolveTripStatus(String(st.student_id), st.bus_id ? String(st.bus_id) : null, date, 'evening');
      return {
        ...st,
        attendance_date: date,
        morning_status: m.status,
        morning_scanned_at: m.scannedAt,
        evening_status: e.status,
        evening_scanned_at: e.scannedAt,
      };
    })
    .filter((row) => {
      if (statusFilter === 'all') return true;
      if (tripFilter === 'morning') return row.morning_status === statusFilter;
      if (tripFilter === 'evening') return row.evening_status === statusFilter;
      return row.morning_status === statusFilter || row.evening_status === statusFilter;
    });

  res.json(enriched);
});

const correctAttendanceSchema = z.object({
  studentId: z.string().min(1),
  date: z.string().min(8),
  tripType: z.enum(['morning', 'evening']),
  status: z.enum(['PENDING', 'PRESENT', 'ABSENT']),
});

adminRouter.put('/attendance/correct', (req: AuthRequest, res) => {
  const parsed = correctAttendanceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid studentId, date, tripType, and status required' });
    return;
  }
  const { studentId, date, tripType, status } = parsed.data;
  const assignment = db
    .prepare('SELECT bus_id, route_id FROM student_bus_assignments WHERE student_id = ?')
    .get(studentId) as { bus_id: string | null; route_id: string | null } | undefined;

  if (!assignment?.bus_id || !assignment?.route_id) {
    res.status(400).json({ error: 'Student has no assigned bus/route' });
    return;
  }

  const existing = db
    .prepare('SELECT id, status FROM attendance WHERE student_id = ? AND attendance_date = ? AND trip_type = ?')
    .get(studentId, date, tripType) as { id: string; status: string } | undefined;

  const scannedAt = status === 'PRESENT' ? new Date().toISOString() : null;

  if (existing) {
    db.prepare('UPDATE attendance SET status = ?, scanned_at = COALESCE(?, scanned_at) WHERE id = ?').run(
      status,
      scannedAt,
      existing.id
    );
  } else {
    db.prepare(
      `INSERT INTO attendance (id, student_id, bus_id, route_id, attendance_date, trip_type, status, scanned_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(uuidv4(), studentId, assignment.bus_id, assignment.route_id, date, tripType, status, scannedAt);
  }

  logAudit(req.user!.userId, 'admin', 'CORRECT_ATTENDANCE', 'attendance', studentId, {
    date,
    tripType,
    previousStatus: existing?.status || 'NONE',
    newStatus: status,
  });

  broadcastEvent('attendance_marked', { studentId, date, tripType, status });
  res.json({ success: true, status });
});

adminRouter.get('/attendance/export', (req, res) => {
  const date = typeof req.query.date === 'string' && req.query.date ? req.query.date : new Date().toISOString().slice(0, 10);
  const students = db
    .prepare(
      `SELECT s.id as student_id, s.register_number, u.full_name, s.department, a.bus_id, b.bus_number, r.route_code
       FROM students s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN student_bus_assignments a ON a.student_id = s.id
       LEFT JOIN buses b ON b.id = a.bus_id
       LEFT JOIN routes r ON r.id = a.route_id
       ORDER BY s.register_number ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const header = 'Register Number,Student Name,Department,Bus,Route,Date,Morning Status,Morning Scanned At,Evening Status,Evening Scanned At';
  const lines = students.map((r) => {
    const m = resolveTripStatus(String(r.student_id), r.bus_id ? String(r.bus_id) : null, date, 'morning');
    const e = resolveTripStatus(String(r.student_id), r.bus_id ? String(r.bus_id) : null, date, 'evening');
    return `"${r.register_number}","${r.full_name}","${r.department}","${r.bus_number || ''}","${r.route_code || ''}","${date}","${m.status}","${m.scannedAt || ''}","${e.status}","${e.scannedAt || ''}"`;
  });
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="busmind-attendance-${date}.csv"`);
  res.send([header, ...lines].join('\n'));
});

// ---------------------------------------------------------------------------
// FEE MANAGEMENT & PAYMENTS
// ---------------------------------------------------------------------------
adminRouter.get('/fees', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT bf.*, s.register_number, s.department, s.year_of_study, u.full_name, u.email,
              b.bus_number, r.route_code
       FROM bus_fees bf
       JOIN students s ON s.id = bf.student_id
       JOIN users u ON u.id = s.user_id
       LEFT JOIN student_bus_assignments a ON a.student_id = s.id
       LEFT JOIN buses b ON b.id = a.bus_id
       LEFT JOIN routes r ON r.id = a.route_id
       ORDER BY s.register_number ASC`
    )
    .all() as Record<string, unknown>[];

  res.json(
    rows.map((r) => ({
      ...r,
      pending_amount: Math.max(0, Number(r.total_fee) - Number(r.amount_paid)),
    }))
  );
});

adminRouter.put('/fees/:studentId', (req: AuthRequest, res) => {
  const totalFee = Number(req.body?.totalFee);
  const dueDate = String(req.body?.dueDate || '2026-12-31');
  if (Number.isNaN(totalFee) || totalFee < 0) {
    res.status(400).json({ error: 'Valid totalFee required' });
    return;
  }

  const fee = db.prepare('SELECT * FROM bus_fees WHERE student_id = ?').get(req.params.studentId) as
    | { id: string; amount_paid: number }
    | undefined;
  if (!fee) {
    res.status(404).json({ error: 'Fee record not found' });
    return;
  }

  const status = fee.amount_paid >= totalFee ? 'PAID' : fee.amount_paid > 0 ? 'PARTIAL' : 'PENDING';
  db.prepare(
    `UPDATE bus_fees SET total_fee = ?, due_date = ?, status = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(totalFee, dueDate, status, fee.id);

  logAudit(req.user!.userId, 'admin', 'UPDATE_BUS_FEE', 'bus_fee', fee.id, { totalFee, dueDate });
  res.json({ success: true });
});

const paymentSchema = z.object({
  studentId: z.string().min(1),
  amount: z.number().positive(),
  paymentMethod: z.enum(['UPI', 'CARD', 'NET_BANKING', 'CASH', 'CHALLAN']),
  transactionRef: z.string().min(3).optional(),
  notes: z.string().optional(),
});

adminRouter.post('/payments', (req: AuthRequest, res) => {
  const parsed = paymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid payment details required' });
    return;
  }
  const d = parsed.data;

  const adminRow = db.prepare('SELECT id FROM admins WHERE user_id = ?').get(req.user!.userId) as
    | { id: string }
    | undefined;
  const fee = db.prepare('SELECT * FROM bus_fees WHERE student_id = ?').get(d.studentId) as
    | { id: string; total_fee: number; amount_paid: number }
    | undefined;
  const student = db.prepare('SELECT user_id FROM students WHERE id = ?').get(d.studentId) as
    | { user_id: string }
    | undefined;

  if (!fee || !student) {
    res.status(404).json({ error: 'Student fee record not found' });
    return;
  }

  const newPaid = fee.amount_paid + d.amount;
  const newStatus = newPaid >= fee.total_fee ? 'PAID' : 'PARTIAL';
  const receiptNumber = `RCP-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
  const txRef = d.transactionRef?.trim() || `TXN-RTC-${Date.now()}`;
  const paymentId = uuidv4();

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO payments (id, bus_fee_id, student_id, amount, payment_method, transaction_ref, receipt_number, recorded_by, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      paymentId,
      fee.id,
      d.studentId,
      d.amount,
      d.paymentMethod,
      txRef,
      receiptNumber,
      adminRow?.id || null,
      d.notes || null
    );

    db.prepare(
      `UPDATE bus_fees SET amount_paid = ?, status = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(newPaid, newStatus, fee.id);

    if (newStatus === 'PAID') {
      db.prepare("UPDATE students SET bus_card_status = 'active' WHERE id = ?").run(d.studentId);
    }

    db.prepare(
      `INSERT INTO notifications (id, user_id, title, message, category)
       VALUES (?, ?, 'Fee Payment Recorded', ?, 'fee')`
    ).run(
      uuidv4(),
      student.user_id,
      `Payment of INR ${d.amount} received (${receiptNumber}). Status: ${newStatus}.`
    );
  });
  tx();

  logAudit(req.user!.userId, 'admin', 'RECORD_PAYMENT', 'payment', paymentId, {
    studentId: d.studentId,
    amount: d.amount,
    receiptNumber,
  });

  res.status(201).json({
    id: paymentId,
    receiptNumber,
    transactionRef: txRef,
    newStatus,
    amountPaid: newPaid,
    pendingAmount: Math.max(0, fee.total_fee - newPaid),
  });
});

adminRouter.get('/fees/export', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT s.register_number, u.full_name, s.department, bf.total_fee, bf.amount_paid,
              (bf.total_fee - bf.amount_paid) as pending_amount, bf.status, bf.due_date
       FROM bus_fees bf
       JOIN students s ON s.id = bf.student_id
       JOIN users u ON u.id = s.user_id
       ORDER BY s.register_number ASC`
    )
    .all() as Record<string, unknown>[];

  const header = 'Register Number,Student Name,Department,Total Fee,Amount Paid,Pending Amount,Status,Due Date';
  const lines = rows.map(
    (r) =>
      `"${r.register_number}","${r.full_name}","${r.department}",${r.total_fee},${r.amount_paid},${Math.max(
        0,
        Number(r.pending_amount)
      )},"${r.status}","${r.due_date}"`
  );
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="busmind-financial-report.csv"');
  res.send([header, ...lines].join('\n'));
});

// ---------------------------------------------------------------------------
// LIVE BUS MONITORING
// ---------------------------------------------------------------------------
adminRouter.get('/monitoring', (_req, res) => {
  const buses = db
    .prepare(
      `SELECT b.*, u.full_name as driver_name, u.phone as driver_phone,
              r.id as route_id, r.route_code, r.route_name, r.origin, r.destination
       FROM buses b
       LEFT JOIN drivers d ON d.id = b.driver_id
       LEFT JOIN users u ON u.id = d.user_id
       LEFT JOIN routes r ON r.assigned_bus_id = b.id
       ORDER BY b.bus_number ASC`
    )
    .all() as Record<string, unknown>[];

  const locStmt = db.prepare(
    `SELECT * FROM bus_locations WHERE bus_id = ? AND trip_active = 1 ORDER BY recorded_at DESC LIMIT 1`
  );
  const stopsStmt = db.prepare('SELECT * FROM route_stops WHERE route_id = ? ORDER BY stop_order ASC');

  res.json(
    buses.map((b) => ({
      ...b,
      liveLocation: locStmt.get(b.id) || null,
      stops: b.route_id ? stopsStmt.all(b.route_id) : [],
    }))
  );
});

// ---------------------------------------------------------------------------
// ANNOUNCEMENTS & DEMO DATA MANAGEMENT
// ---------------------------------------------------------------------------
adminRouter.get('/announcements', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT a.*, u.full_name as author_name
       FROM announcements a
       JOIN users u ON u.id = a.created_by
       ORDER BY a.created_at DESC`
    )
    .all();
  res.json(rows);
});

const announcementSchema = z.object({
  title: z.string().min(3),
  message: z.string().min(5),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
  targetType: z.enum(['all', 'route', 'bus', 'drivers']).default('all'),
  targetId: z.string().nullable().optional(),
});

adminRouter.post('/announcements', (req: AuthRequest, res) => {
  const parsed = announcementSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Title and message are required' });
    return;
  }
  const d = parsed.data;
  const id = uuidv4();

  db.prepare(
    `INSERT INTO announcements (id, title, message, priority, target_type, target_id, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, d.title, d.message, d.priority, d.targetType, d.targetId || null, req.user!.userId);

  let recipients: { user_id: string }[] = [];
  if (d.targetType === 'all') {
    recipients = db.prepare("SELECT id as user_id FROM users WHERE role = 'student'").all() as { user_id: string }[];
  } else if (d.targetType === 'drivers') {
    recipients = db.prepare("SELECT id as user_id FROM users WHERE role = 'driver'").all() as { user_id: string }[];
  } else if (d.targetType === 'route' && d.targetId) {
    recipients = db
      .prepare(
        `SELECT s.user_id FROM student_bus_assignments a JOIN students s ON s.id = a.student_id WHERE a.route_id = ?`
      )
      .all(d.targetId) as { user_id: string }[];
  } else if (d.targetType === 'bus' && d.targetId) {
    recipients = db
      .prepare(
        `SELECT s.user_id FROM student_bus_assignments a JOIN students s ON s.id = a.student_id WHERE a.bus_id = ?`
      )
      .all(d.targetId) as { user_id: string }[];
  }

  const insertNotif = db.prepare(
    `INSERT INTO notifications (id, user_id, title, message, category) VALUES (?, ?, ?, ?, 'announcement')`
  );
  for (const r of recipients) {
    insertNotif.run(uuidv4(), r.user_id, d.title, d.message);
  }

  logAudit(req.user!.userId, 'admin', 'CREATE_ANNOUNCEMENT', 'announcement', id, {
    targetType: d.targetType,
    notifiedCount: recipients.length,
  });

  broadcastEvent('announcement', { id, title: d.title, message: d.message, priority: d.priority });
  res.status(201).json({ id, notifiedCount: recipients.length });
});

adminRouter.post('/demo-data/clear', (req: AuthRequest, res) => {
  const demoStudents = db.prepare('SELECT user_id FROM students WHERE is_demo = 1').all() as { user_id: string }[];
  const tx = db.transaction(() => {
    for (const s of demoStudents) {
      db.prepare('DELETE FROM users WHERE id = ?').run(s.user_id);
    }
  });
  tx();

  logAudit(req.user!.userId, 'admin', 'CLEAR_DEMO_DATA', 'student', null, {
    removedStudents: demoStudents.length,
  });
  res.json({ success: true, removedStudents: demoStudents.length });
});
