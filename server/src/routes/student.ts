import { Router } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth.js';
import { broadcastEvent } from '../realtime.js';
import { resolveTripStatus } from '../lib/attendanceStatus.js';

export const studentRouter = Router();

studentRouter.use(requireAuth, requireRole('student'));

studentRouter.get('/dashboard', (req: AuthRequest, res) => {
  const userId = req.user!.userId;

  const student = db
    .prepare(
      `SELECT s.*, u.email, u.full_name, u.phone, u.avatar_url
       FROM students s
       JOIN users u ON u.id = s.user_id
       WHERE s.user_id = ?`
    )
    .get(userId) as Record<string, unknown> | undefined;

  if (!student) {
    res.status(404).json({ error: 'Student profile not found' });
    return;
  }

  const assignment = db
    .prepare(
      `SELECT a.id as assignment_id, a.academic_year,
              b.id as bus_id, b.bus_number, b.registration_number, b.capacity, b.model, b.current_status as bus_status, b.is_available,
              d.id as driver_id, du.full_name as driver_name, du.phone as driver_phone, d.license_number, d.experience_years, d.status as driver_status,
              r.id as route_id, r.route_code, r.route_name, r.origin, r.destination, r.morning_departure, r.evening_departure, r.estimated_duration_mins, r.distance_km,
              rs.id as boarding_stop_id, rs.stop_name as boarding_stop_name, rs.pickup_time as boarding_pickup_time, rs.drop_time as boarding_drop_time, rs.latitude as boarding_lat, rs.longitude as boarding_lng
       FROM student_bus_assignments a
       LEFT JOIN buses b ON b.id = a.bus_id
       LEFT JOIN drivers d ON d.id = b.driver_id
       LEFT JOIN users du ON du.id = d.user_id
       LEFT JOIN routes r ON r.id = a.route_id
       LEFT JOIN route_stops rs ON rs.id = a.boarding_stop_id
       WHERE a.student_id = ?`
    )
    .get(student.id) as Record<string, unknown> | undefined;

  const stops = assignment?.route_id
    ? db
        .prepare('SELECT * FROM route_stops WHERE route_id = ? ORDER BY stop_order ASC')
        .all(assignment.route_id)
    : [];

  // Live bus location (only if driver has an active trip)
  const liveLocation = assignment?.bus_id
    ? db
        .prepare(
          `SELECT * FROM bus_locations
           WHERE bus_id = ? AND trip_active = 1
           ORDER BY recorded_at DESC LIMIT 1`
        )
        .get(assignment.bus_id)
    : null;

  // Today's attendance: independent morning & evening (PENDING until scanned or session closes)
  const todayStr = new Date().toISOString().slice(0, 10);
  const busIdStr = assignment?.bus_id ? String(assignment.bus_id) : null;
  const morningToday = resolveTripStatus(String(student.id), busIdStr, todayStr, 'morning');
  const eveningToday = resolveTripStatus(String(student.id), busIdStr, todayStr, 'evening');

  // Build independent Morning & Evening attendance history for recent dates
  const rawHistory = db
    .prepare(
      `SELECT att.*, b.bus_number, r.route_code, r.route_name
       FROM attendance att
       JOIN buses b ON b.id = att.bus_id
       JOIN routes r ON r.id = att.route_id
       WHERE att.student_id = ?
       ORDER BY att.attendance_date DESC, att.trip_type ASC
       LIMIT 60`
    )
    .all(student.id) as Array<{
    id: string;
    attendance_date: string;
    trip_type: 'morning' | 'evening';
    status: string;
    scanned_at: string | null;
    bus_number: string;
    route_code: string;
  }>;

  const dateSet = new Set<string>([todayStr, ...rawHistory.map((h) => h.attendance_date)]);
  const sortedDates = Array.from(dateSet).sort((a, b) => (a < b ? 1 : -1)).slice(0, 15);
  const attendanceHistory: Array<{
    id: string;
    attendance_date: string;
    trip_type: 'morning' | 'evening';
    status: string;
    scanned_at: string | null;
    bus_number: string;
    route_code: string;
  }> = [];

  for (const d of sortedDates) {
    for (const t of ['morning', 'evening'] as const) {
      const match = rawHistory.find((h) => h.attendance_date === d && h.trip_type === t);
      if (match) {
        attendanceHistory.push(match);
      } else {
        const resolved = resolveTripStatus(String(student.id), busIdStr, d, t);
        attendanceHistory.push({
          id: `${d}-${t}`,
          attendance_date: d,
          trip_type: t,
          status: resolved.status,
          scanned_at: resolved.scannedAt,
          bus_number: String(assignment?.bus_number || '-'),
          route_code: String(assignment?.route_code || '-'),
        });
      }
    }
  }

  // Fee & payments
  const fee = db
    .prepare('SELECT * FROM bus_fees WHERE student_id = ? ORDER BY academic_year DESC LIMIT 1')
    .get(student.id) as
    | {
        id: string;
        student_id: string;
        academic_year: string;
        total_fee: number;
        amount_paid: number;
        due_date: string;
        status: string;
      }
    | undefined;

  const payments = db
    .prepare('SELECT * FROM payments WHERE student_id = ? ORDER BY paid_at DESC')
    .all(student.id);

  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(userId);

  const announcements = db
    .prepare(
      `SELECT a.*, u.full_name as author_name
       FROM announcements a
       JOIN users u ON u.id = a.created_by
       WHERE a.target_type = 'all'
          OR (a.target_type = 'route' AND a.target_id = ?)
          OR (a.target_type = 'bus' AND a.target_id = ?)
       ORDER BY a.created_at DESC LIMIT 20`
    )
    .all(assignment?.route_id ?? '', assignment?.bus_id ?? '');

  res.json({
    student: {
      id: student.id,
      userId: student.user_id,
      fullName: student.full_name,
      email: student.email,
      phone: student.phone,
      avatarUrl: student.avatar_url,
      registerNumber: student.register_number,
      department: student.department,
      yearOfStudy: student.year_of_study,
      busCardNumber: student.bus_card_number,
      busCardStatus: student.bus_card_status,
      busCardValidUntil: student.bus_card_valid_until,
      isDemo: Boolean(student.is_demo),
    },
    assignment: assignment || null,
    stops,
    liveLocation: liveLocation || null,
    todayAttendance: {
      date: todayStr,
      morning: morningToday,
      evening: eveningToday,
    },
    attendanceHistory,
    fee: fee
      ? {
          ...fee,
          pendingAmount: Math.max(0, fee.total_fee - fee.amount_paid),
        }
      : null,
    payments,
    notifications,
    announcements,
  });
});

const scanQrSchema = z.object({
  token: z.string().min(6),
  expectedTripType: z.enum(['morning', 'evening']).optional(),
});

studentRouter.post('/attendance/scan', (req: AuthRequest, res) => {
  const parsed = scanQrSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid QR code payload' });
    return;
  }

  const userId = req.user!.userId;
  const student = db
    .prepare('SELECT * FROM students WHERE user_id = ?')
    .get(userId) as { id: string; register_number: string } | undefined;

  if (!student) {
    res.status(404).json({ error: 'Student profile not found' });
    return;
  }

  const assignment = db
    .prepare('SELECT * FROM student_bus_assignments WHERE student_id = ?')
    .get(student.id) as { bus_id: string | null; route_id: string | null } | undefined;

  if (!assignment?.bus_id || !assignment?.route_id) {
    res.status(400).json({ error: 'No bus or route assigned to your profile. Contact Transport Admin.' });
    return;
  }

  const qrSession = db
    .prepare('SELECT * FROM qr_sessions WHERE token = ?')
    .get(parsed.data.token.trim()) as
    | {
        id: string;
        bus_id: string;
        route_id: string;
        trip_type: 'morning' | 'evening';
        expires_at: string;
        is_active: number;
      }
    | undefined;

  if (!qrSession) {
    res.status(400).json({ error: 'Unrecognized QR code. Please scan the active bus boarding QR.' });
    return;
  }

  if (!qrSession.is_active) {
    res.status(400).json({ error: 'This QR session has been closed by the driver.' });
    return;
  }

  if (new Date(qrSession.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'QR code has expired. Ask the driver to refresh the boarding QR.' });
    return;
  }

  if (qrSession.bus_id !== assignment.bus_id) {
    res.status(403).json({
      error: 'Bus mismatch: This QR code belongs to a different bus than your assigned bus.',
    });
    return;
  }

  const tripType = qrSession.trip_type === 'evening' ? 'evening' : 'morning';
  const tripLabel = tripType === 'evening' ? 'Evening' : 'Morning';

  if (parsed.data.expectedTripType && parsed.data.expectedTripType !== tripType) {
    res.status(400).json({
      error: `Trip mismatch: This QR code is for the ${tripLabel.toUpperCase()} trip, not ${parsed.data.expectedTripType.toUpperCase()}.`,
    });
    return;
  }

  const existing = db
    .prepare(
      "SELECT id, scanned_at FROM attendance WHERE student_id = ? AND attendance_date = date('now') AND trip_type = ?"
    )
    .get(student.id, tripType) as { id: string; scanned_at: string } | undefined;

  if (existing) {
    res.status(409).json({
      error: `${tripLabel} Attendance Already Recorded`,
    });
    return;
  }

  const attendanceId = uuidv4();
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT INTO attendance (id, student_id, bus_id, route_id, qr_session_id, attendance_date, trip_type, status, scanned_at)
     VALUES (?, ?, ?, ?, ?, date('now'), ?, 'PRESENT', ?)`
  ).run(attendanceId, student.id, assignment.bus_id, assignment.route_id, qrSession.id, tripType, nowIso);

  db.prepare(
    `INSERT INTO notifications (id, user_id, title, message, category)
     VALUES (?, ?, ?, ?, 'attendance')`
  ).run(
    uuidv4(),
    userId,
    `${tripLabel} Boarding Attendance Confirmed`,
    `Your ${tripType} trip bus attendance has been marked PRESENT via QR verification.`
  );

  broadcastEvent('attendance_marked', {
    studentId: student.id,
    busId: assignment.bus_id,
    routeId: assignment.route_id,
    tripType,
    status: 'PRESENT',
    scannedAt: nowIso,
  });

  res.json({
    success: true,
    tripType,
    status: 'PRESENT',
    scannedAt: nowIso,
    message: `${tripLabel} trip boarding verified! Attendance marked PRESENT.`,
  });
});

studentRouter.post('/notifications/read', (req: AuthRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.userId);
  res.json({ success: true });
});
