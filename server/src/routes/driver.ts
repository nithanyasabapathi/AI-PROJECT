import { Router } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import { db } from '../db.js';
import { requireAuth, requireRole, logAudit, type AuthRequest } from '../middleware/auth.js';
import { broadcastEvent } from '../realtime.js';
import { resolveTripStatus } from '../lib/attendanceStatus.js';

export const driverRouter = Router();

driverRouter.use(requireAuth, requireRole('driver'));

function getDriverContext(userId: string) {
  const driver = db
    .prepare(
      `SELECT d.*, u.full_name, u.email, u.phone, u.avatar_url
       FROM drivers d
       JOIN users u ON u.id = d.user_id
       WHERE d.user_id = ?`
    )
    .get(userId) as Record<string, unknown> | undefined;

  if (!driver) return null;

  const bus = db
    .prepare('SELECT * FROM buses WHERE driver_id = ?')
    .get(driver.id) as Record<string, unknown> | undefined;

  const route = bus
    ? (db.prepare('SELECT * FROM routes WHERE assigned_bus_id = ?').get(bus.id) as Record<string, unknown> | undefined)
    : undefined;

  return { driver, bus: bus || null, route: route || null };
}

driverRouter.get('/dashboard', (req: AuthRequest, res) => {
  const ctx = getDriverContext(req.user!.userId);
  if (!ctx) {
    res.status(404).json({ error: 'Driver profile not found' });
    return;
  }

  const stops = ctx.route
    ? db
        .prepare('SELECT * FROM route_stops WHERE route_id = ? ORDER BY stop_order ASC')
        .all(ctx.route.id)
    : [];

  const todayStr = new Date().toISOString().slice(0, 10);
  const rawStudents = ctx.bus
    ? (db
        .prepare(
          `SELECT s.id as student_id, s.register_number, s.department, s.year_of_study,
                  u.full_name, u.phone, rs.stop_name, rs.pickup_time
           FROM student_bus_assignments a
           JOIN students s ON s.id = a.student_id
           JOIN users u ON u.id = s.user_id
           LEFT JOIN route_stops rs ON rs.id = a.boarding_stop_id
           WHERE a.bus_id = ?
           ORDER BY rs.stop_order ASC, u.full_name ASC`
        )
        .all(ctx.bus.id) as Array<Record<string, unknown>>)
    : [];

  const boardingList = rawStudents.map((st) => {
    const m = resolveTripStatus(String(st.student_id), String(ctx.bus!.id), todayStr, 'morning');
    const e = resolveTripStatus(String(st.student_id), String(ctx.bus!.id), todayStr, 'evening');
    return {
      ...st,
      morning_status: m.status,
      morning_scanned_at: m.scannedAt,
      evening_status: e.status,
      evening_scanned_at: e.scannedAt,
    };
  });

  const activeQr = ctx.bus
    ? db
        .prepare(
          `SELECT * FROM qr_sessions
           WHERE bus_id = ? AND is_active = 1 AND expires_at > datetime('now')
           ORDER BY created_at DESC LIMIT 1`
        )
        .get(ctx.bus.id)
    : null;

  const latestLocation = ctx.bus
    ? db
        .prepare(
          `SELECT * FROM bus_locations
           WHERE bus_id = ? AND trip_active = 1
           ORDER BY recorded_at DESC LIMIT 1`
        )
        .get(ctx.bus.id)
    : null;

  res.json({
    driver: ctx.driver,
    bus: ctx.bus,
    route: ctx.route,
    stops,
    boardingList,
    activeQr: activeQr || null,
    latestLocation: latestLocation || null,
  });
});

driverRouter.post('/trip/start', (req: AuthRequest, res) => {
  const ctx = getDriverContext(req.user!.userId);
  if (!ctx?.bus || !ctx?.route) {
    res.status(400).json({ error: 'No bus or route assigned to this driver' });
    return;
  }

  db.prepare("UPDATE drivers SET status = 'on_trip' WHERE id = ?").run(ctx.driver.id);
  db.prepare("UPDATE buses SET current_status = 'on_route', updated_at = datetime('now') WHERE id = ?").run(ctx.bus.id);

  logAudit(req.user!.userId, 'driver', 'TRIP_START', 'bus', String(ctx.bus.id));

  broadcastEvent('trip_status', {
    busId: ctx.bus.id,
    busNumber: ctx.bus.bus_number,
    status: 'on_route',
  });

  res.json({ success: true, status: 'on_route', message: 'Trip started. Location sharing enabled.' });
});

driverRouter.post('/trip/end', (req: AuthRequest, res) => {
  const ctx = getDriverContext(req.user!.userId);
  if (!ctx?.bus) {
    res.status(400).json({ error: 'No bus assigned to this driver' });
    return;
  }

  db.prepare("UPDATE drivers SET status = 'available' WHERE id = ?").run(ctx.driver.id);
  db.prepare("UPDATE buses SET current_status = 'parked', updated_at = datetime('now') WHERE id = ?").run(ctx.bus.id);
  db.prepare('UPDATE qr_sessions SET is_active = 0 WHERE bus_id = ?').run(ctx.bus.id);
  db.prepare('UPDATE bus_locations SET trip_active = 0 WHERE bus_id = ?').run(ctx.bus.id);

  logAudit(req.user!.userId, 'driver', 'TRIP_END', 'bus', String(ctx.bus.id));

  broadcastEvent('trip_status', {
    busId: ctx.bus.id,
    busNumber: ctx.bus.bus_number,
    status: 'parked',
  });

  res.json({ success: true, status: 'parked', message: 'Trip ended. Location sharing stopped.' });
});

driverRouter.post('/qr/generate', (req: AuthRequest, res) => {
  const ctx = getDriverContext(req.user!.userId);
  if (!ctx?.bus || !ctx?.route) {
    res.status(400).json({ error: 'No bus or route assigned to generate QR' });
    return;
  }

  const tripType = req.body?.tripType === 'evening' ? 'evening' : 'morning';

  // Deactivate previous sessions for this bus
  db.prepare('UPDATE qr_sessions SET is_active = 0 WHERE bus_id = ?').run(ctx.bus.id);

  const token = `BUSMIND-${ctx.bus.bus_number}-${tripType.toUpperCase()}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const sessionDate = new Date().toISOString().slice(0, 10);
  const id = uuidv4();

  db.prepare(
    `INSERT INTO qr_sessions (id, bus_id, route_id, driver_id, token, trip_type, session_date, expires_at, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
  ).run(id, ctx.bus.id, ctx.route.id, ctx.driver.id, token, tripType, sessionDate, expiresAt);

  broadcastEvent('qr_generated', { busId: ctx.bus.id, tripType, expiresAt });

  res.json({
    id,
    token,
    tripType,
    sessionDate,
    expiresAt,
    busId: ctx.bus.id,
    routeId: ctx.route.id,
    busNumber: ctx.bus.bus_number,
    routeCode: ctx.route.route_code,
  });
});

driverRouter.post('/qr/close', (req: AuthRequest, res) => {
  const ctx = getDriverContext(req.user!.userId);
  if (!ctx?.bus) {
    res.status(400).json({ error: 'No bus assigned' });
    return;
  }
  db.prepare('UPDATE qr_sessions SET is_active = 0 WHERE bus_id = ? AND is_active = 1').run(ctx.bus.id);
  broadcastEvent('qr_closed', { busId: ctx.bus.id });
  res.json({ success: true, message: 'Active QR session closed. Unscanned students marked ABSENT.' });
});

const locationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  speedKmh: z.number().min(0).max(140).optional(),
  etaMinutes: z.number().int().min(0).max(300).optional(),
});

driverRouter.post('/location', (req: AuthRequest, res) => {
  const parsed = locationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid GPS coordinates are required' });
    return;
  }

  const ctx = getDriverContext(req.user!.userId);
  if (!ctx?.bus) {
    res.status(400).json({ error: 'No bus assigned' });
    return;
  }

  if (ctx.driver.status !== 'on_trip') {
    res.status(403).json({
      error: 'Location tracking only operates during an active trip. Start trip first.',
    });
    return;
  }

  const { latitude, longitude, speedKmh = 32, etaMinutes = 18 } = parsed.data;
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT INTO bus_locations (id, bus_id, driver_id, latitude, longitude, speed_kmh, eta_minutes, trip_active, is_simulated, recorded_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?)`
  ).run(uuidv4(), ctx.bus.id, ctx.driver.id, latitude, longitude, speedKmh, etaMinutes, nowIso);

  broadcastEvent('bus_location', {
    busId: ctx.bus.id,
    busNumber: ctx.bus.bus_number,
    latitude,
    longitude,
    speedKmh,
    etaMinutes,
    recordedAt: nowIso,
  });

  res.json({ success: true, recordedAt: nowIso });
});

const reportSchema = z.object({
  type: z.enum(['delay', 'breakdown']),
  message: z.string().min(5).max(500),
});

driverRouter.post('/report', (req: AuthRequest, res) => {
  const parsed = reportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Report type and message (min 5 chars) required' });
    return;
  }

  const ctx = getDriverContext(req.user!.userId);
  if (!ctx?.bus) {
    res.status(400).json({ error: 'No bus assigned' });
    return;
  }

  const newStatus = parsed.data.type === 'breakdown' ? 'breakdown' : 'delayed';
  db.prepare("UPDATE buses SET current_status = ?, updated_at = datetime('now') WHERE id = ?").run(
    newStatus,
    ctx.bus.id
  );

  const title =
    parsed.data.type === 'breakdown'
      ? `URGENT: Bus ${ctx.bus.bus_number} Breakdown Reported`
      : `Bus ${ctx.bus.bus_number} Delay Alert`;

  // Notify assigned students
  const students = db
    .prepare(
      `SELECT u.id as user_id
       FROM student_bus_assignments a
       JOIN students s ON s.id = a.student_id
       JOIN users u ON u.id = s.user_id
       WHERE a.bus_id = ?`
    )
    .all(ctx.bus.id) as { user_id: string }[];

  const admins = db
    .prepare("SELECT id as user_id FROM users WHERE role = 'admin'")
    .all() as { user_id: string }[];

  const insertNotif = db.prepare(
    `INSERT INTO notifications (id, user_id, title, message, category) VALUES (?, ?, ?, ?, ?)`
  );

  for (const recipient of [...students, ...admins]) {
    insertNotif.run(uuidv4(), recipient.user_id, title, parsed.data.message, parsed.data.type);
  }

  logAudit(req.user!.userId, 'driver', `REPORT_${newStatus.toUpperCase()}`, 'bus', String(ctx.bus.id), {
    message: parsed.data.message,
  });

  broadcastEvent('bus_alert', {
    busId: ctx.bus.id,
    busNumber: ctx.bus.bus_number,
    type: parsed.data.type,
    title,
    message: parsed.data.message,
  });

  res.json({ success: true, status: newStatus, notifiedCount: students.length });
});
