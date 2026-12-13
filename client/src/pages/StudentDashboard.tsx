import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bus,
  MapPin,
  QrCode,
  CreditCard,
  Bell,
  CheckCircle2,
  XCircle,
  Clock,
  Download,
  Camera,
  AlertTriangle,
  User,
  Megaphone,
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { Layout, type NavItem } from '../components/Layout';
import { BusMap, type MapStop } from '../components/BusMap';
import { AiAssistant } from '../components/AiAssistant';
import { apiFetch, getToken } from '../lib/api';

interface StudentDashboardData {
  student: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    avatarUrl: string | null;
    registerNumber: string;
    department: string;
    yearOfStudy: number;
    busCardNumber: string | null;
    busCardStatus: string;
    busCardValidUntil: string | null;
    isDemo: boolean;
  };
  assignment: {
    bus_id: string | null;
    bus_number: string | null;
    registration_number: string | null;
    capacity: number | null;
    model: string | null;
    bus_status: string | null;
    driver_name: string | null;
    driver_phone: string | null;
    license_number: string | null;
    route_id: string | null;
    route_code: string | null;
    route_name: string | null;
    origin: string | null;
    destination: string | null;
    morning_departure: string | null;
    evening_departure: string | null;
    boarding_stop_name: string | null;
    boarding_pickup_time: string | null;
  } | null;
  stops: MapStop[];
  liveLocation: {
    latitude: number;
    longitude: number;
    speed_kmh: number;
    eta_minutes: number;
    recorded_at: string;
  } | null;
  todayAttendance: {
    date: string;
    morning: {
      status: 'PENDING' | 'PRESENT' | 'ABSENT';
      scannedAt: string | null;
    };
    evening: {
      status: 'PENDING' | 'PRESENT' | 'ABSENT';
      scannedAt: string | null;
    };
  };
  attendanceHistory: Array<{
    id: string;
    attendance_date: string;
    trip_type: 'morning' | 'evening';
    status: 'PENDING' | 'PRESENT' | 'ABSENT';
    scanned_at: string | null;
    bus_number: string;
    route_code: string;
  }>;
  fee: {
    id: string;
    academic_year: string;
    total_fee: number;
    amount_paid: number;
    pendingAmount: number;
    due_date: string;
    status: string;
  } | null;
  payments: Array<{
    id: string;
    amount: number;
    payment_method: string;
    transaction_ref: string;
    receipt_number: string;
    paid_at: string;
    notes: string | null;
  }>;
  notifications: Array<{
    id: string;
    title: string;
    message: string;
    category: string;
    is_read: number;
    created_at: string;
  }>;
  announcements: Array<{
    id: string;
    title: string;
    message: string;
    priority: string;
    created_at: string;
    author_name: string;
  }>;
}

export function StudentDashboard() {
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('my-bus');
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  // QR Scanner state (independent Morning & Evening scanners)
  const [activeScannerTrip, setActiveScannerTrip] = useState<'morning' | 'evening' | null>(null);
  const [morningQrInput, setMorningQrInput] = useState('');
  const [eveningQrInput, setEveningQrInput] = useState('');
  const [morningScanMsg, setMorningScanMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [eveningScanMsg, setEveningScanMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [submittingTrip, setSubmittingTrip] = useState<'morning' | 'evening' | null>(null);
  const qrRegionRef = useRef<Html5Qrcode | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiFetch<StudentDashboardData>('/student/dashboard');
      setData(res);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load student dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Real-time SSE connection
  useEffect(() => {
    const token = getToken();
    if (!token) return;
    const es = new EventSource(`/api/auth/events?token=${encodeURIComponent(token)}`);
    es.addEventListener('connected', () => setRealtimeConnected(true));
    es.addEventListener('bus_location', () => loadDashboard());
    es.addEventListener('trip_status', () => loadDashboard());
    es.addEventListener('bus_alert', () => loadDashboard());
    es.addEventListener('announcement', () => loadDashboard());
    es.addEventListener('qr_generated', () => loadDashboard());
    es.addEventListener('qr_closed', () => loadDashboard());
    es.onerror = () => setRealtimeConnected(false);
    return () => es.close();
  }, [loadDashboard]);

  // Cleanup camera on unmount or tab switch
  useEffect(() => {
    return () => {
      if (qrRegionRef.current) {
        qrRegionRef.current.stop().catch(() => {});
        qrRegionRef.current = null;
      }
    };
  }, [activeTab]);

  async function submitQrToken(tokenValue: string, tripType: 'morning' | 'evening') {
    if (!tokenValue.trim() || submittingTrip) return;
    setSubmittingTrip(tripType);
    const setMsg = tripType === 'morning' ? setMorningScanMsg : setEveningScanMsg;
    setMsg(null);
    try {
      const res = await apiFetch<{ message: string }>('/student/attendance/scan', {
        method: 'POST',
        body: JSON.stringify({ token: tokenValue.trim(), expectedTripType: tripType }),
      });
      setMsg({ type: 'success', text: res.message });
      if (tripType === 'morning') setMorningQrInput('');
      else setEveningQrInput('');
      await loadDashboard();
    } catch (err) {
      setMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'QR verification failed',
      });
    } finally {
      setSubmittingTrip(null);
    }
  }

  async function startCameraScan(tripType: 'morning' | 'evening') {
    const setMsg = tripType === 'morning' ? setMorningScanMsg : setEveningScanMsg;
    setMsg(null);
    await stopCameraScan();
    setActiveScannerTrip(tripType);
    setTimeout(async () => {
      try {
        const scanner = new Html5Qrcode(`student-qr-reader-${tripType}`);
        qrRegionRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          async (decodedText) => {
            await scanner.stop().catch(() => {});
            qrRegionRef.current = null;
            setActiveScannerTrip(null);
            await submitQrToken(decodedText, tripType);
          },
          () => {}
        );
      } catch {
        setActiveScannerTrip(null);
        setMsg({
          type: 'error',
          text: 'Camera unavailable or permission denied. Use the QR token input below.',
        });
      }
    }, 50);
  }

  async function stopCameraScan() {
    if (qrRegionRef.current) {
      await qrRegionRef.current.stop().catch(() => {});
      qrRegionRef.current = null;
    }
    setActiveScannerTrip(null);
  }

  function statusBadgeClass(status: string) {
    if (status === 'PRESENT') return 'bg-emerald-100 text-emerald-700 border-emerald-200';
    if (status === 'ABSENT') return 'bg-rose-100 text-rose-700 border-rose-200';
    return 'bg-amber-100 text-amber-800 border-amber-200';
  }

  async function markAllNotificationsRead() {
    await apiFetch('/student/notifications/read', { method: 'POST' });
    await loadDashboard();
  }

  function downloadReceipt(payment: StudentDashboardData['payments'][0]) {
    if (!data) return;
    const html = `<!doctype html>
<html><head><title>Receipt ${payment.receipt_number}</title>
<style>body{font-family:Arial,sans-serif;max-width:640px;margin:40px auto;padding:24px;border:1px solid #cbd5e1;border-radius:12px}
h1{color:#0f2042;margin:0} .muted{color:#64748b;font-size:13px}
table{width:100%;border-collapse:collapse;margin-top:20px} td{padding:8px 0;border-bottom:1px solid #e2e8f0;font-size:14px}
.total{font-weight:bold;font-size:16px;color:#0f2042}</style></head>
<body>
<h1>BUSMIND AI — Transport Fee Receipt</h1>
<p class="muted">Rathinam Technical Campus, Eachanari, Coimbatore, Tamil Nadu</p>
<hr/>
<table>
<tr><td>Receipt Number</td><td><strong>${payment.receipt_number}</strong></td></tr>
<tr><td>Transaction Ref</td><td>${payment.transaction_ref}</td></tr>
<tr><td>Student Name</td><td>${data.student.fullName}</td></tr>
<tr><td>Register Number</td><td>${data.student.registerNumber}</td></tr>
<tr><td>Department / Year</td><td>${data.student.department} — Year ${data.student.yearOfStudy}</td></tr>
<tr><td>Bus & Route</td><td>${data.assignment?.bus_number || '-'} (${data.assignment?.route_code || '-'})</td></tr>
<tr><td>Payment Method</td><td>${payment.payment_method}</td></tr>
<tr><td>Paid On</td><td>${new Date(payment.paid_at).toLocaleString()}</td></tr>
<tr class="total"><td>Amount Paid</td><td>INR ${payment.amount.toLocaleString()}</td></tr>
</table>
<p class="muted" style="margin-top:24px">This is a system-generated official transport fee receipt.</p>
</body></html>`;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${payment.receipt_number}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-navy-900 border-t-transparent" />
          <p className="mt-3 text-sm font-medium text-slate-600">Loading your BUSMIND AI portal...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <AlertTriangle className="mx-auto h-10 w-10 text-red-500" />
          <h2 className="mt-3 text-lg font-bold text-slate-900">Unable to load dashboard</h2>
          <p className="mt-1 text-sm text-slate-600">{error}</p>
          <button
            onClick={loadDashboard}
            className="mt-4 rounded-xl bg-navy-900 px-4 py-2 text-sm font-semibold text-white"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const unreadCount = data.notifications.filter((n) => !n.is_read).length;
  const morningPresent = data.todayAttendance.morning.status === 'PRESENT';
  const eveningPresent = data.todayAttendance.evening.status === 'PRESENT';
  const bothTripsPresent = morningPresent && eveningPresent;

  const navItems: NavItem[] = [
    { id: 'my-bus', label: 'My Bus & Pass', icon: <Bus className="h-4 w-4" /> },
    { id: 'tracking', label: 'Live Bus Tracking', icon: <MapPin className="h-4 w-4" /> },
    {
      id: 'attendance',
      label: 'QR Attendance',
      icon: <QrCode className="h-4 w-4" />,
      badge: `${(morningPresent ? 1 : 0) + (eveningPresent ? 1 : 0)}/2`,
    },
    { id: 'fees', label: 'Fee Management', icon: <CreditCard className="h-4 w-4" /> },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: <Bell className="h-4 w-4" />,
      badge: unreadCount,
    },
  ];

  const liveMarkers =
    data.liveLocation && data.assignment?.bus_id
      ? [
          {
            busId: data.assignment.bus_id,
            busNumber: data.assignment.bus_number || 'Bus',
            routeCode: data.assignment.route_code || undefined,
            status: data.assignment.bus_status || 'on_route',
            latitude: data.liveLocation.latitude,
            longitude: data.liveLocation.longitude,
            speedKmh: data.liveLocation.speed_kmh,
            etaMinutes: data.liveLocation.eta_minutes,
            recordedAt: data.liveLocation.recorded_at,
          },
        ]
      : [];

  return (
    <Layout
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      title="Student Transport Portal"
      subtitle={`${data.student.fullName} • ${data.student.registerNumber}`}
      realtimeConnected={realtimeConnected}
    >
      {/* Top Student Profile Summary Strip */}
      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <img
              src={data.student.avatarUrl || 'https://api.dicebear.com/9.x/initials/svg?seed=RTC'}
              alt={data.student.fullName}
              className="h-14 w-14 rounded-2xl border-2 border-sky-100 object-cover"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-navy-900">{data.student.fullName}</h2>
                {data.student.isDemo && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                    DEMO PROFILE
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Reg: <span className="font-semibold text-slate-700">{data.student.registerNumber}</span> •{' '}
                {data.student.department} (Year {data.student.yearOfStudy}) • {data.student.email}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-50 px-3.5 py-2 border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500">Bus & Route</p>
              <p className="text-sm font-bold text-navy-900">
                {data.assignment?.bus_number || 'Unassigned'} ({data.assignment?.route_code || '-'})
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3.5 py-2 border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500">Boarding Stop</p>
              <p className="truncate text-sm font-bold text-navy-900">
                {data.assignment?.boarding_stop_name || 'Not set'}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3.5 py-2 border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500">Bus Card</p>
              <p className="text-sm font-bold uppercase text-emerald-700">{data.student.busCardStatus}</p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3.5 py-2 border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500">Fee Status</p>
              <p
                className={`text-sm font-bold ${
                  data.fee?.status === 'PAID' ? 'text-emerald-700' : 'text-amber-600'
                }`}
              >
                {data.fee?.status || 'N/A'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* TAB A: MY BUS */}
      {activeTab === 'my-bus' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
            <h3 className="text-base font-bold text-navy-900">Assigned Bus & Route Details</h3>
            {data.assignment?.bus_id ? (
              <div className="mt-4 space-y-5">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-xl bg-navy-50 p-4">
                    <p className="text-xs text-navy-600 font-medium">Bus Number</p>
                    <p className="mt-1 text-xl font-extrabold text-navy-900">{data.assignment.bus_number}</p>
                    <p className="text-xs text-slate-600">{data.assignment.registration_number}</p>
                  </div>
                  <div className="rounded-xl bg-sky-50 p-4">
                    <p className="text-xs text-sky-700 font-medium">Route</p>
                    <p className="mt-1 text-base font-bold text-navy-900">{data.assignment.route_code}</p>
                    <p className="text-xs text-slate-600">{data.assignment.route_name}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4 border border-slate-200">
                    <p className="text-xs text-slate-500 font-medium">Bus Card Validity</p>
                    <p className="mt-1 text-base font-bold text-navy-900">{data.student.busCardNumber}</p>
                    <p className="text-xs text-emerald-700">Valid until {data.student.busCardValidUntil}</p>
                  </div>
                </div>

                <div>
                  <h4 className="mb-3 text-sm font-semibold text-navy-900">Route Stops & Timings</h4>
                  <div className="space-y-2">
                    {data.stops.map((stop) => {
                      const isMyStop = stop.stop_name === data.assignment?.boarding_stop_name;
                      return (
                        <div
                          key={stop.id}
                          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-sm ${
                            isMyStop
                              ? 'border-sky-300 bg-sky-50 font-semibold text-navy-900'
                              : 'border-slate-100 bg-slate-50/50 text-slate-700'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-white">
                              {stop.stop_order}
                            </span>
                            {stop.stop_name}
                            {isMyStop && (
                              <span className="rounded-full bg-sky-500 px-2 py-0.5 text-[10px] font-bold text-white">
                                YOUR STOP
                              </span>
                            )}
                          </span>
                          <span className="text-xs font-mono text-slate-600">Pickup {stop.pickup_time}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-500">No bus assigned yet. Contact Transport Admin.</p>
            )}
          </div>

          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-navy-900">Driver Information</h3>
              {data.assignment?.driver_name ? (
                <div className="mt-4 space-y-3 text-sm">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-navy-100 text-navy-900">
                      <User className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-bold text-navy-900">{data.assignment.driver_name}</p>
                      <p className="text-xs text-slate-500">License: {data.assignment.license_number}</p>
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-1">
                    <p>
                      <span className="text-slate-500">Contact:</span>{' '}
                      <span className="font-semibold text-slate-800">{data.assignment.driver_phone}</span>
                    </p>
                    <p>
                      <span className="text-slate-500">Morning Departure:</span>{' '}
                      <span className="font-semibold text-slate-800">{data.assignment.morning_departure}</span>
                    </p>
                    <p>
                      <span className="text-slate-500">Evening Departure:</span>{' '}
                      <span className="font-semibold text-slate-800">{data.assignment.evening_departure}</span>
                    </p>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-500">No driver assigned.</p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-navy-900">Today's Boarding Status</h3>
                <span className="text-xs text-slate-500">{data.todayAttendance.date}</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <p className="text-[11px] font-semibold uppercase text-slate-500">Morning Trip</p>
                  <p className={`mt-1 text-sm font-extrabold ${morningPresent ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {data.todayAttendance.morning.status}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <p className="text-[11px] font-semibold uppercase text-slate-500">Evening Trip</p>
                  <p className={`mt-1 text-sm font-extrabold ${eveningPresent ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {data.todayAttendance.evening.status}
                  </p>
                </div>
              </div>
              {!bothTripsPresent && (
                <button
                  onClick={() => setActiveTab('attendance')}
                  className="mt-3 w-full rounded-xl bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800"
                >
                  Scan Boarding QR
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB B: LIVE BUS TRACKING */}
      {activeTab === 'tracking' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-navy-900">Live Bus Location & Route Map</h3>
              <p className="text-xs text-slate-500">
                Real-time GPS coordinates are displayed only when your assigned driver starts an active trip.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                  data.assignment?.bus_status === 'delayed'
                    ? 'bg-amber-100 text-amber-800'
                    : data.assignment?.bus_status === 'breakdown'
                    ? 'bg-red-100 text-red-800'
                    : data.assignment?.bus_status === 'on_route'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                Status: {data.assignment?.bus_status?.replace('_', ' ') || 'parked'}
              </span>
            </div>
          </div>

          {data.liveLocation ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-emerald-50 p-3 text-xs">
                <p className="text-emerald-700 font-medium">Estimated Arrival</p>
                <p className="text-lg font-bold text-emerald-900">{data.liveLocation.eta_minutes} mins</p>
              </div>
              <div className="rounded-xl bg-sky-50 p-3 text-xs">
                <p className="text-sky-700 font-medium">Current Speed</p>
                <p className="text-lg font-bold text-navy-900">{data.liveLocation.speed_kmh} km/h</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 text-xs border border-slate-200">
                <p className="text-slate-500 font-medium">Last Updated</p>
                <p className="text-sm font-bold text-navy-900">
                  {new Date(data.liveLocation.recorded_at).toLocaleTimeString()}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
              <Clock className="h-4 w-4 text-slate-400" />
              <span>
                No active trip GPS broadcast right now. Route stops are shown below; live bus pin will appear
                once the driver starts the trip and shares location.
              </span>
            </div>
          )}

          <BusMap stops={data.stops} liveBuses={liveMarkers} heightClass="h-[420px]" />
        </div>
      )}

      {/* TAB C: QR ATTENDANCE */}
      {activeTab === 'attendance' && (
        <div className="space-y-6">
          {/* Two Independent Trip Cards */}
          <div className="grid gap-6 lg:grid-cols-2">
            {(['morning', 'evening'] as const).map((trip) => {
              const tripInfo = data.todayAttendance[trip];
              const isPresent = tripInfo.status === 'PRESENT';
              const isAbsent = tripInfo.status === 'ABSENT';
              const isCameraOpen = activeScannerTrip === trip;
              const tokenVal = trip === 'morning' ? morningQrInput : eveningQrInput;
              const setTokenVal = trip === 'morning' ? setMorningQrInput : setEveningQrInput;
              const msg = trip === 'morning' ? morningScanMsg : eveningScanMsg;
              const label = trip === 'morning' ? 'MORNING TRIP' : 'EVENING TRIP';
              const btnLabel = trip === 'morning' ? 'Scan Morning QR' : 'Scan Evening QR';

              return (
                <div key={trip} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-bold text-navy-900">{label}</h3>
                      <p className="text-xs text-slate-500">{data.todayAttendance.date}</p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${statusBadgeClass(
                        tripInfo.status
                      )}`}
                    >
                      {isPresent ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : isAbsent ? (
                        <XCircle className="h-3.5 w-3.5" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" />
                      )}
                      {tripInfo.status}
                    </span>
                  </div>

                  {isPresent ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 space-y-1">
                      <p className="font-bold">Attendance Verified Successfully</p>
                      <p className="text-xs">
                        Verified at: {tripInfo.scannedAt ? new Date(tripInfo.scannedAt).toLocaleString() : '-'}
                      </p>
                      <button
                        disabled
                        className="mt-2 w-full cursor-not-allowed rounded-xl bg-emerald-200/70 py-2 text-xs font-semibold text-emerald-900"
                      >
                        {trip === 'morning' ? 'Morning Attendance Already Recorded' : 'Evening Attendance Already Recorded'}
                      </button>
                    </div>
                  ) : (
                    <>
                      <p className="text-xs text-slate-600">
                        {isAbsent
                          ? `The ${trip} trip session closed without a verified scan.`
                          : `Status is PENDING until you scan the driver's ${trip} trip QR code.`}
                      </p>

                      <div className="flex gap-2">
                        {!isCameraOpen ? (
                          <button
                            onClick={() => startCameraScan(trip)}
                            className="flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-800"
                          >
                            <Camera className="h-4 w-4" />
                            {btnLabel}
                          </button>
                        ) : (
                          <button
                            onClick={stopCameraScan}
                            className="flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white"
                          >
                            Stop Camera
                          </button>
                        )}
                      </div>

                      <div
                        id={`student-qr-reader-${trip}`}
                        className={isCameraOpen ? 'overflow-hidden rounded-xl border border-slate-200' : 'hidden'}
                      />

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          submitQrToken(tokenVal, trip);
                        }}
                        className="space-y-2 border-t border-slate-100 pt-3"
                      >
                        <label className="block text-xs font-semibold text-slate-600">
                          Or Enter {trip === 'morning' ? 'Morning' : 'Evening'} QR Token
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={tokenVal}
                            onChange={(e) => setTokenVal(e.target.value)}
                            placeholder={`BUSMIND-RTC-01-${trip.toUpperCase()}-...`}
                            className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono focus:border-sky-500 focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={submittingTrip === trip || !tokenVal.trim()}
                            className="rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-50"
                          >
                            {submittingTrip === trip ? 'Verifying...' : 'Verify'}
                          </button>
                        </div>
                      </form>
                    </>
                  )}

                  {msg && (
                    <div
                      className={`rounded-xl border p-3 text-xs font-medium ${
                        msg.type === 'success'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-rose-200 bg-rose-50 text-rose-800'
                      }`}
                    >
                      {msg.text}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Attendance History Table */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-navy-900">Attendance History</h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="py-2.5">Date</th>
                    <th className="py-2.5">Trip</th>
                    <th className="py-2.5">Bus / Route</th>
                    <th className="py-2.5">Status</th>
                    <th className="py-2.5">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.attendanceHistory.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2.5 font-medium text-slate-800">{row.attendance_date}</td>
                      <td className="py-2.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            row.trip_type === 'evening'
                              ? 'bg-indigo-100 text-indigo-700'
                              : 'bg-sky-100 text-sky-700'
                          }`}
                        >
                          {row.trip_type.toUpperCase()}
                        </span>
                      </td>
                      <td className="py-2.5 text-slate-600">
                        {row.bus_number} ({row.route_code})
                      </td>
                      <td className="py-2.5">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusBadgeClass(
                            row.status
                          )}`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-xs text-slate-500">
                        {row.scanned_at ? new Date(row.scanned_at).toLocaleTimeString() : '-'}
                      </td>
                    </tr>
                  ))}
                  {data.attendanceHistory.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-xs text-slate-400">
                        No attendance records yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB D: FEE MANAGEMENT */}
      {activeTab === 'fees' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Total Bus Fee</p>
              <p className="mt-1 text-2xl font-extrabold text-navy-900">
                ₹{(data.fee?.total_fee ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Amount Paid</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-600">
                ₹{(data.fee?.amount_paid ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Pending Amount</p>
              <p className="mt-1 text-2xl font-extrabold text-rose-600">
                ₹{(data.fee?.pendingAmount ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Due Date & Status</p>
              <p className="mt-1 text-lg font-bold text-navy-900">{data.fee?.status || 'N/A'}</p>
              <p className="text-xs text-slate-500">Due: {data.fee?.due_date || '-'}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-navy-900">Payment History & Receipts</h3>
              <span className="text-xs text-slate-500">
                Payments are verified and recorded exclusively by Transport Administrators.
              </span>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="py-2.5">Receipt #</th>
                    <th className="py-2.5">Transaction Ref</th>
                    <th className="py-2.5">Method</th>
                    <th className="py-2.5">Amount</th>
                    <th className="py-2.5">Date</th>
                    <th className="py-2.5 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 font-mono text-xs font-bold text-navy-900">{p.receipt_number}</td>
                      <td className="py-3 font-mono text-xs text-slate-600">{p.transaction_ref}</td>
                      <td className="py-3 text-slate-700">{p.payment_method}</td>
                      <td className="py-3 font-bold text-emerald-700">₹{p.amount.toLocaleString()}</td>
                      <td className="py-3 text-xs text-slate-500">{new Date(p.paid_at).toLocaleDateString()}</td>
                      <td className="py-3 text-right">
                        <button
                          onClick={() => downloadReceipt(p)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download
                        </button>
                      </td>
                    </tr>
                  ))}
                  {data.payments.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-xs text-slate-400">
                        No payment transactions recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB E: NOTIFICATIONS & ANNOUNCEMENTS */}
      {activeTab === 'notifications' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">Your Notifications</h3>
              {unreadCount > 0 && (
                <button
                  onClick={markAllNotificationsRead}
                  className="text-xs font-semibold text-sky-600 hover:underline"
                >
                  Mark all read
                </button>
              )}
            </div>
            <div className="mt-4 space-y-3">
              {data.notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border p-3.5 text-sm ${
                    n.is_read ? 'border-slate-100 bg-white' : 'border-sky-200 bg-sky-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-navy-900">{n.title}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                      {n.category}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    {new Date(n.created_at).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-sky-600" />
              <h3 className="text-base font-bold text-navy-900">Campus Transport Announcements</h3>
            </div>
            <div className="mt-4 space-y-3">
              {data.announcements.map((a) => (
                <div key={a.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-navy-900">{a.title}</h4>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        a.priority === 'urgent' || a.priority === 'high'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-sky-100 text-sky-700'
                      }`}
                    >
                      {a.priority}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{a.message}</p>
                  <p className="mt-2 text-[11px] text-slate-400">
                    By {a.author_name} • {new Date(a.created_at).toLocaleDateString()}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <AiAssistant />
    </Layout>
  );
}
