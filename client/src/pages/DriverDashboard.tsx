import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bus,
  Play,
  Square,
  QrCode,
  Navigation,
  AlertTriangle,
  Users,
  MapPin,
  Copy,
  Check,
  RefreshCw,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Layout, type NavItem } from '../components/Layout';
import { BusMap, type MapStop } from '../components/BusMap';
import { AiAssistant } from '../components/AiAssistant';
import { apiFetch, getToken } from '../lib/api';

interface DriverDashboardData {
  driver: {
    id: string;
    full_name: string;
    email: string;
    phone: string;
    license_number: string;
    license_expiry: string;
    experience_years: number;
    status: 'available' | 'on_trip' | 'off_duty';
  };
  bus: {
    id: string;
    bus_number: string;
    registration_number: string;
    capacity: number;
    model: string;
    current_status: string;
  } | null;
  route: {
    id: string;
    route_code: string;
    route_name: string;
    origin: string;
    destination: string;
    morning_departure: string;
    evening_departure: string;
  } | null;
  stops: MapStop[];
  boardingList: Array<{
    student_id: string;
    register_number: string;
    full_name: string;
    department: string;
    year_of_study: number;
    phone: string | null;
    stop_name: string | null;
    pickup_time: string | null;
    morning_status: 'PENDING' | 'PRESENT' | 'ABSENT';
    morning_scanned_at: string | null;
    evening_status: 'PENDING' | 'PRESENT' | 'ABSENT';
    evening_scanned_at: string | null;
  }>;
  activeQr: {
    id: string;
    token: string;
    trip_type: string;
    session_date?: string;
    expires_at: string;
  } | null;
  latestLocation: {
    latitude: number;
    longitude: number;
    speed_kmh: number;
    eta_minutes: number;
    recorded_at: string;
  } | null;
}

export function DriverDashboard() {
  const [data, setData] = useState<DriverDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('trip');
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [sharingGps, setSharingGps] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [reportType, setReportType] = useState<'delay' | 'breakdown'>('delay');
  const [reportMsg, setReportMsg] = useState('');
  const watchIdRef = useRef<number | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiFetch<DriverDashboardData>('/driver/dashboard');
      setData(res);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to load' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    const token = getToken();
    if (!token) return;
    const es = new EventSource(`/api/auth/events?token=${encodeURIComponent(token)}`);
    es.addEventListener('connected', () => setRealtimeConnected(true));
    es.addEventListener('attendance_marked', () => loadDashboard());
    es.onerror = () => setRealtimeConnected(false);
    return () => es.close();
  }, [loadDashboard]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  async function handleStartTrip() {
    setFeedback(null);
    try {
      const res = await apiFetch<{ message: string }>('/driver/trip/start', { method: 'POST' });
      setFeedback({ type: 'success', text: res.message });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to start trip' });
    }
  }

  async function handleEndTrip() {
    setFeedback(null);
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setSharingGps(false);
    try {
      const res = await apiFetch<{ message: string }>('/driver/trip/end', { method: 'POST' });
      setFeedback({ type: 'success', text: res.message });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to end trip' });
    }
  }

  async function handleCloseQr() {
    setFeedback(null);
    try {
      const res = await apiFetch<{ message: string }>('/driver/qr/close', { method: 'POST' });
      setFeedback({ type: 'success', text: res.message });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to close QR session' });
    }
  }
  async function handleGenerateQr(tripType: 'morning' | 'evening' = 'morning') {
    setFeedback(null);
    try {
      await apiFetch('/driver/qr/generate', {
        method: 'POST',
        body: JSON.stringify({ tripType }),
      });
      setFeedback({ type: 'success', text: `New 10-minute ${tripType.toUpperCase()} boarding QR code generated!` });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to generate QR' });
    }
  }

  function startGpsSharing() {
    if (!navigator.geolocation) {
      setFeedback({ type: 'error', text: 'Geolocation is not supported by this browser.' });
      return;
    }
    setSharingGps(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        try {
          await apiFetch('/driver/location', {
            method: 'POST',
            body: JSON.stringify({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              speedKmh: pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 30,
              etaMinutes: 15,
            }),
          });
          await loadDashboard();
        } catch (err) {
          setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Location update failed' });
        }
      },
      (err) => {
        setSharingGps(false);
        setFeedback({ type: 'error', text: `GPS permission error: ${err.message}` });
      },
      { enableHighAccuracy: true, maximumAge: 5000 }
    );
  }

  async function pushStopLocation(stop: MapStop) {
    try {
      await apiFetch('/driver/location', {
        method: 'POST',
        body: JSON.stringify({
          latitude: stop.latitude,
          longitude: stop.longitude,
          speedKmh: 34,
          etaMinutes: Math.max(5, (data?.stops.length || 5 - stop.stop_order) * 6),
        }),
      });
      setFeedback({ type: 'success', text: `Location updated to ${stop.stop_name}` });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update location' });
    }
  }

  async function handleReportSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reportMsg.trim()) return;
    try {
      const res = await apiFetch<{ notifiedCount: number }>('/driver/report', {
        method: 'POST',
        body: JSON.stringify({ type: reportType, message: reportMsg.trim() }),
      });
      setReportMsg('');
      setFeedback({
        type: 'success',
        text: `Alert sent to ${res.notifiedCount} assigned students and Transport Admin.`,
      });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to send alert' });
    }
  }

  if (loading || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-navy-900 border-t-transparent" />
      </div>
    );
  }

  const isOnTrip = data.driver.status === 'on_trip';
  const morningPresentCount = data.boardingList.filter((s) => s.morning_status === 'PRESENT').length;
  const eveningPresentCount = data.boardingList.filter((s) => s.evening_status === 'PRESENT').length;

  const navItems: NavItem[] = [
    { id: 'trip', label: 'Trip & GPS Control', icon: <Navigation className="h-4 w-4" /> },
    { id: 'qr', label: 'Boarding QR Code', icon: <QrCode className="h-4 w-4" /> },
    {
      id: 'students',
      label: 'Boarding List',
      icon: <Users className="h-4 w-4" />,
      badge: `AM ${morningPresentCount} | PM ${eveningPresentCount}`,
    },
    { id: 'report', label: 'Report Delay / Issue', icon: <AlertTriangle className="h-4 w-4" /> },
  ];

  const liveMarkers =
    data.latestLocation && data.bus
      ? [
          {
            busId: data.bus.id,
            busNumber: data.bus.bus_number,
            routeCode: data.route?.route_code,
            status: data.bus.current_status,
            latitude: data.latestLocation.latitude,
            longitude: data.latestLocation.longitude,
            speedKmh: data.latestLocation.speed_kmh,
            etaMinutes: data.latestLocation.eta_minutes,
            recordedAt: data.latestLocation.recorded_at,
          },
        ]
      : [];

  return (
    <Layout
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      title="Driver Operations Console"
      subtitle={`${data.driver.full_name} • Bus ${data.bus?.bus_number || 'Unassigned'}`}
      realtimeConnected={realtimeConnected}
    >
      {feedback && (
        <div
          className={`mb-5 rounded-xl border p-3.5 text-sm font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Driver & Bus Header Strip */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Assigned Bus</p>
          <p className="mt-1 text-xl font-extrabold text-navy-900">{data.bus?.bus_number || 'None'}</p>
          <p className="text-xs text-slate-500">
            {data.bus?.registration_number} • {data.bus?.model}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Assigned Route</p>
          <p className="mt-1 text-lg font-bold text-navy-900">
            {data.route ? `${data.route.route_code}: ${data.route.route_name}` : 'Unassigned'}
          </p>
          <p className="text-xs text-slate-500">
            Morning {data.route?.morning_departure} • Evening {data.route?.evening_departure}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Trip & Boarding</p>
          <p className={`mt-1 text-lg font-extrabold uppercase ${isOnTrip ? 'text-emerald-600' : 'text-slate-600'}`}>
            {isOnTrip ? 'ON ACTIVE TRIP' : 'PARKED / STANDBY'}
          </p>
          <p className="text-xs text-slate-500">
            Morning: <strong>{morningPresentCount}</strong> • Evening: <strong>{eveningPresentCount}</strong> /{' '}
            {data.boardingList.length} students
          </p>
        </div>
      </div>

      {activeTab === 'trip' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-navy-900">Trip & GPS Controls</h3>
            <div className="flex gap-3">
              <button
                onClick={handleStartTrip}
                disabled={isOnTrip}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
              >
                <Play className="h-4 w-4" />
                Start Trip
              </button>
              <button
                onClick={handleEndTrip}
                disabled={!isOnTrip}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 py-3 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-40"
              >
                <Square className="h-4 w-4" />
                End Trip
              </button>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-3">
              <p className="text-xs text-slate-600">
                Location tracking operates only during an active trip with device permission.
              </p>
              <button
                onClick={startGpsSharing}
                disabled={!isOnTrip || sharingGps}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy-900 py-2.5 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-40"
              >
                <Navigation className="h-4 w-4" />
                {sharingGps ? 'Sharing Live Device GPS...' : 'Share Live Device GPS'}
              </button>

              {isOnTrip && data.stops.length > 0 && (
                <div className="pt-2">
                  <p className="mb-2 text-xs font-semibold text-slate-500">
                    Quick Check-in at Route Stop (Updates Live Map):
                  </p>
                  <div className="space-y-1.5">
                    {data.stops.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => pushStopLocation(s)}
                        className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-left text-xs hover:bg-sky-50"
                      >
                        <span className="font-medium text-navy-900">
                          {s.stop_order}. {s.stop_name}
                        </span>
                        <MapPin className="h-3.5 w-3.5 text-sky-600" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
            <h3 className="mb-3 text-base font-bold text-navy-900">Route Map & Live Position</h3>
            <BusMap stops={data.stops} liveBuses={liveMarkers} heightClass="h-[420px]" />
          </div>
        </div>
      )}

      {activeTab === 'qr' && (
        <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm space-y-5">
          <div>
            <h3 className="text-lg font-bold text-navy-900">Bus Boarding QR Code</h3>
            <p className="text-xs text-slate-500">
              Display this QR code to students boarding Bus {data.bus?.bus_number}. Valid for 10 minutes.
            </p>
          </div>

          {data.activeQr ? (
            <div className="space-y-4">
              <div className="mx-auto inline-flex rounded-2xl border-4 border-navy-900 bg-white p-4">
                <QRCodeSVG value={data.activeQr.token} size={210} />
              </div>
              <div className="rounded-xl bg-slate-50 p-3 text-xs">
                <p className="text-slate-500">QR Verification Token</p>
                <div className="mt-1 flex items-center justify-center gap-2">
                  <code className="font-mono font-bold text-navy-900">{data.activeQr.token}</code>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(data.activeQr!.token);
                      setCopiedToken(true);
                      setTimeout(() => setCopiedToken(false), 2000);
                    }}
                    className="rounded-lg border border-slate-200 p-1 hover:bg-white"
                    title="Copy token"
                  >
                    {copiedToken ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Expires: {new Date(data.activeQr.expires_at).toLocaleTimeString()}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-sm text-slate-500">
              No active QR session. Generate one below when boarding begins.
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-3">
            <button
              onClick={() => handleGenerateQr('morning')}
              className="flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-800"
            >
              <RefreshCw className="h-4 w-4" />
              Generate Morning Trip QR
            </button>
            <button
              onClick={() => handleGenerateQr('evening')}
              className="flex items-center gap-2 rounded-xl border border-navy-900 px-4 py-2.5 text-xs font-semibold text-navy-900 hover:bg-navy-50"
            >
              <RefreshCw className="h-4 w-4" />
              Generate Evening Trip QR
            </button>
            {data.activeQr && (
              <button
                onClick={handleCloseQr}
                className="flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Close Active Session
              </button>
            )}
          </div>
        </div>
      )}

      {activeTab === 'students' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-base font-bold text-navy-900">
            Assigned Student Boarding List (Morning {morningPresentCount}/{data.boardingList.length} • Evening{' '}
            {eveningPresentCount}/{data.boardingList.length})
          </h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                  <th className="py-2.5">Reg No</th>
                  <th className="py-2.5">Student Name</th>
                  <th className="py-2.5">Dept / Year</th>
                  <th className="py-2.5">Boarding Stop</th>
                  <th className="py-2.5">Morning</th>
                  <th className="py-2.5">Evening</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.boardingList.map((st) => (
                  <tr key={st.student_id}>
                    <td className="py-2.5 font-mono text-xs font-semibold text-navy-900">{st.register_number}</td>
                    <td className="py-2.5 font-medium text-slate-800">{st.full_name}</td>
                    <td className="py-2.5 text-slate-600">
                      {st.department} • Yr {st.year_of_study}
                    </td>
                    <td className="py-2.5 text-slate-600">
                      {st.stop_name || '-'} ({st.pickup_time || '-'})
                    </td>
                    <td className="py-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          st.morning_status === 'PRESENT'
                            ? 'bg-emerald-100 text-emerald-700'
                            : st.morning_status === 'ABSENT'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {st.morning_status}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          st.evening_status === 'PRESENT'
                            ? 'bg-emerald-100 text-emerald-700'
                            : st.evening_status === 'ABSENT'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {st.evening_status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'report' && (
        <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-base font-bold text-navy-900">Report Delay or Bus Breakdown</h3>
          <p className="mt-1 text-xs text-slate-500">
            This immediately updates your bus status and notifies all assigned students and the Transport Admin.
          </p>
          <form onSubmit={handleReportSubmit} className="mt-5 space-y-4">
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setReportType('delay')}
                className={`flex-1 rounded-xl border py-2.5 text-xs font-bold ${
                  reportType === 'delay'
                    ? 'border-amber-500 bg-amber-50 text-amber-800'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                Traffic / Route Delay
              </button>
              <button
                type="button"
                onClick={() => setReportType('breakdown')}
                className={`flex-1 rounded-xl border py-2.5 text-xs font-bold ${
                  reportType === 'breakdown'
                    ? 'border-rose-500 bg-rose-50 text-rose-800'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                Mechanical Breakdown
              </button>
            </div>
            <textarea
              rows={4}
              required
              value={reportMsg}
              onChange={(e) => setReportMsg(e.target.value)}
              placeholder="Describe the location and estimated delay or issue..."
              className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-sky-500 focus:outline-none"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-navy-900 py-3 text-sm font-semibold text-white hover:bg-navy-800"
            >
              Send Immediate Alert
            </button>
          </form>
        </div>
      )}

      <AiAssistant />
    </Layout>
  );
}
