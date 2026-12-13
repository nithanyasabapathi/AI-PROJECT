import { db } from '../db.js';

export type AttendanceStatus = 'PENDING' | 'PRESENT' | 'ABSENT';
export type TripType = 'morning' | 'evening';

export interface ResolvedTripStatus {
  status: AttendanceStatus;
  scannedAt: string | null;
}

export function resolveTripStatus(
  studentId: string,
  busId: string | null,
  dateStr: string,
  tripType: TripType
): ResolvedTripStatus {
  const existing = db
    .prepare(
      `SELECT status, scanned_at FROM attendance
       WHERE student_id = ? AND attendance_date = ? AND trip_type = ?`
    )
    .get(studentId, dateStr, tripType) as
    | { status: AttendanceStatus; scanned_at: string | null }
    | undefined;

  if (existing) {
    return { status: existing.status, scannedAt: existing.scanned_at };
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  if (dateStr < todayStr) {
    return { status: 'ABSENT', scannedAt: null };
  }

  if (!busId) {
    return { status: 'PENDING', scannedAt: null };
  }

  const sessions = db
    .prepare(
      `SELECT is_active, expires_at FROM qr_sessions
       WHERE bus_id = ? AND trip_type = ? AND session_date = ?`
    )
    .all(busId, tripType, dateStr) as Array<{ is_active: number; expires_at: string }>;

  if (sessions.length === 0) {
    // Session hasn't opened yet today -> PENDING
    return { status: 'PENDING', scannedAt: null };
  }

  const nowMs = Date.now();
  const hasOpenSession = sessions.some(
    (s) => s.is_active === 1 && new Date(s.expires_at).getTime() > nowMs
  );

  return {
    status: hasOpenSession ? 'PENDING' : 'ABSENT',
    scannedAt: null,
  };
}
