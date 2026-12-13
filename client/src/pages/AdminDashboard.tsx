import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Bus,
  Route,
  ClipboardCheck,
  CreditCard,
  MapPin,
  Megaphone,
  Download,
  Upload,
  Plus,
  Trash2,
  Edit3,
  ShieldAlert,
  Search,
  QrCode,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { Layout, type NavItem } from '../components/Layout';
import { BusMap } from '../components/BusMap';
import { AiAssistant } from '../components/AiAssistant';
import { apiFetch, downloadCsv, getToken } from '../lib/api';

const CHART_COLORS = ['#0f2042', '#0284c7', '#10b981', '#f59e0b', '#ef4444'];

export function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('overview');
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Dashboard data
  const [dash, setDash] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [buses, setBuses] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [routes, setRoutes] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [fees, setFees] = useState<any[]>([]);
  const [monitoring, setMonitoring] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);

  // Filters
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [studentRouteFilter, setStudentRouteFilter] = useState('');
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [attRouteFilter, setAttRouteFilter] = useState('');
  const [attBusFilter, setAttBusFilter] = useState('');
  const [attTripFilter, setAttTripFilter] = useState<'all' | 'morning' | 'evening'>('all');
  const [attStatusFilter, setAttStatusFilter] = useState<'all' | 'PRESENT' | 'ABSENT' | 'PENDING'>('all');
  const [attSearch, setAttSearch] = useState('');
  const [adminQrBusId, setAdminQrBusId] = useState('');
  const [adminActiveQr, setAdminActiveQr] = useState<any>(null);

  // Forms
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState<any>(null);
  const [studentForm, setStudentForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    registerNumber: '',
    department: 'CSE',
    yearOfStudy: 1,
    busId: '',
    routeId: '',
    boardingStopId: '',
    totalFee: 24000,
  });

  const [busForm, setBusForm] = useState({
    busNumber: '',
    registrationNumber: '',
    capacity: 52,
    driverId: '',
    model: '',
  });

  const [routeForm, setRouteForm] = useState({
    routeCode: '',
    routeName: '',
    origin: '',
    morningDeparture: '07:15',
    eveningDeparture: '16:45',
    assignedBusId: '',
  });

  const [stopForm, setStopForm] = useState({
    routeId: '',
    stopName: '',
    stopOrder: 1,
    pickupTime: '07:30',
    dropTime: '17:15',
    latitude: 10.99,
    longitude: 76.96,
  });

  const [paymentModal, setPaymentModal] = useState<any>(null);
  const [paymentForm, setPaymentForm] = useState({
    amount: 5000,
    paymentMethod: 'UPI',
    transactionRef: '',
    notes: '',
  });

  const [annForm, setAnnForm] = useState({
    title: '',
    message: '',
    priority: 'normal',
    targetType: 'all',
    targetId: '',
  });

  function notify(type: 'success' | 'error', text: string) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  }

  const loadAll = useCallback(async () => {
    try {
      const qs = dateFrom && dateTo ? `?from=${dateFrom}&to=${dateTo}` : '';
      const [d, s, b, dr, r, f, m, a] = await Promise.all([
        apiFetch(`/admin/dashboard${qs}`),
        apiFetch(`/admin/students?search=${encodeURIComponent(studentSearch)}&routeId=${studentRouteFilter}`),
        apiFetch('/admin/buses'),
        apiFetch('/admin/drivers'),
        apiFetch('/admin/routes'),
        apiFetch('/admin/fees'),
        apiFetch('/admin/monitoring'),
        apiFetch('/admin/announcements'),
      ]);
      setDash(d);
      setStudents(s as any[]);
      setBuses(b as any[]);
      setDrivers(dr as any[]);
      setRoutes(r as any[]);
      setFees(f as any[]);
      setMonitoring(m as any[]);
      setAnnouncements(a as any[]);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load admin data');
    }
  }, [dateFrom, dateTo, studentSearch, studentRouteFilter]);

  const loadAttendance = useCallback(async () => {
    try {
      const rows = await apiFetch(
        `/admin/attendance?date=${attDate}&routeId=${attRouteFilter}&busId=${attBusFilter}&tripType=${attTripFilter}&status=${attStatusFilter}&search=${encodeURIComponent(
          attSearch
        )}`
      );
      setAttendance(rows as any[]);
    } catch {
      // ignore
    }
  }, [attDate, attRouteFilter, attBusFilter, attTripFilter, attStatusFilter, attSearch]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  useEffect(() => {
    const token = getToken();
    if (!token) return;
    const es = new EventSource(`/api/auth/events?token=${encodeURIComponent(token)}`);
    es.addEventListener('connected', () => setRealtimeConnected(true));
    es.addEventListener('bus_location', () => loadAll());
    es.addEventListener('trip_status', () => loadAll());
    es.addEventListener('attendance_marked', () => {
      loadAll();
      loadAttendance();
    });
    es.addEventListener('bus_alert', () => loadAll());
    es.onerror = () => setRealtimeConnected(false);
    return () => es.close();
  }, [loadAll, loadAttendance]);

  // Handlers
  async function handleSaveStudent(e: React.FormEvent) {
    e.preventDefault();
    try {
      const payload = {
        ...studentForm,
        yearOfStudy: Number(studentForm.yearOfStudy),
        totalFee: Number(studentForm.totalFee),
        busId: studentForm.busId || null,
        routeId: studentForm.routeId || null,
        boardingStopId: studentForm.boardingStopId || null,
      };
      if (editingStudent) {
        await apiFetch(`/admin/students/${editingStudent.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('success', 'Student updated successfully');
      } else {
        await apiFetch('/admin/students', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('success', 'Student added successfully');
      }
      setShowStudentModal(false);
      setEditingStudent(null);
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save student');
    }
  }

  async function handleDeleteStudent(id: string) {
    if (!confirm('Delete this student permanently?')) return;
    try {
      await apiFetch(`/admin/students/${id}`, { method: 'DELETE' });
      notify('success', 'Student deleted');
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Delete failed');
    }
  }

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await apiFetch<{ inserted: number; errors: string[] }>('/admin/students/csv', {
        method: 'POST',
        body: fd,
      });
      notify('success', `Imported ${res.inserted} students (${res.errors.length} skipped)`);
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'CSV upload failed');
    } finally {
      e.target.value = '';
    }
  }

  async function handleAddBus(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/admin/buses', {
        method: 'POST',
        body: JSON.stringify({
          ...busForm,
          capacity: Number(busForm.capacity),
          driverId: busForm.driverId || null,
        }),
      });
      setBusForm({ busNumber: '', registrationNumber: '', capacity: 52, driverId: '', model: '' });
      notify('success', 'Bus added to fleet');
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to add bus');
    }
  }

  async function handleDeleteBus(id: string) {
    if (!confirm('Delete this bus?')) return;
    await apiFetch(`/admin/buses/${id}`, { method: 'DELETE' });
    notify('success', 'Bus removed');
    await loadAll();
  }

  async function handleAddRoute(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/admin/routes', {
        method: 'POST',
        body: JSON.stringify({ ...routeForm, assignedBusId: routeForm.assignedBusId || null }),
      });
      setRouteForm({
        routeCode: '',
        routeName: '',
        origin: '',
        morningDeparture: '07:15',
        eveningDeparture: '16:45',
        assignedBusId: '',
      });
      notify('success', 'Route created');
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create route');
    }
  }

  async function handleAddStop(e: React.FormEvent) {
    e.preventDefault();
    if (!stopForm.routeId) return;
    try {
      await apiFetch(`/admin/routes/${stopForm.routeId}/stops`, {
        method: 'POST',
        body: JSON.stringify({
          ...stopForm,
          stopOrder: Number(stopForm.stopOrder),
          latitude: Number(stopForm.latitude),
          longitude: Number(stopForm.longitude),
        }),
      });
      notify('success', 'Stop added to route');
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to add stop');
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!paymentModal) return;
    try {
      const res = await apiFetch<{ receiptNumber: string }>('/admin/payments', {
        method: 'POST',
        body: JSON.stringify({
          studentId: paymentModal.student_id,
          amount: Number(paymentForm.amount),
          paymentMethod: paymentForm.paymentMethod,
          transactionRef: paymentForm.transactionRef || undefined,
          notes: paymentForm.notes || undefined,
        }),
      });
      notify('success', `Payment recorded! Receipt: ${res.receiptNumber}`);
      setPaymentModal(null);
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to record payment');
    }
  }

  async function handleCreateAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ notifiedCount: number }>('/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({ ...annForm, targetId: annForm.targetId || null }),
      });
      setAnnForm({ title: '', message: '', priority: 'normal', targetType: 'all', targetId: '' });
      notify('success', `Announcement sent to ${res.notifiedCount} recipients`);
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to send announcement');
    }
  }

  async function handleAdminGenerateQr(tripType: 'morning' | 'evening') {
    const targetBus = adminQrBusId || buses[0]?.id;
    if (!targetBus) return;
    try {
      const res = await apiFetch('/admin/qr/generate', {
        method: 'POST',
        body: JSON.stringify({ busId: targetBus, tripType }),
      });
      setAdminActiveQr(res);
      notify('success', `Generated ${tripType.toUpperCase()} Trip QR code`);
      await loadAttendance();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to generate QR');
    }
  }

  async function handleAdminCloseQr() {
    const targetBus = adminQrBusId || buses[0]?.id;
    if (!targetBus) return;
    try {
      await apiFetch('/admin/qr/close', {
        method: 'POST',
        body: JSON.stringify({ busId: targetBus }),
      });
      setAdminActiveQr(null);
      notify('success', 'Closed active QR sessions for bus. Unscanned students marked ABSENT.');
      await loadAttendance();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to close QR session');
    }
  }

  async function handleCorrectAttendance(studentId: string, tripType: 'morning' | 'evening', status: string) {
    try {
      await apiFetch('/admin/attendance/correct', {
        method: 'PUT',
        body: JSON.stringify({ studentId, date: attDate, tripType, status }),
      });
      notify('success', `Updated ${tripType} attendance to ${status} (logged in audit trail)`);
      await loadAttendance();
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update attendance');
    }
  }

  async function handleClearDemoData() {
    if (!confirm('Remove all clearly labelled demo students so you can import real college data?')) return;
    try {
      const res = await apiFetch<{ removedStudents: number }>('/admin/demo-data/clear', { method: 'POST' });
      notify('success', `Cleared ${res.removedStudents} demo student records.`);
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to clear demo data');
    }
  }

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Analytics Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'students', label: 'Students', icon: <Users className="h-4 w-4" />, badge: students.length },
    { id: 'buses', label: 'Buses & Fleet', icon: <Bus className="h-4 w-4" />, badge: buses.length },
    { id: 'routes', label: 'Routes & Stops', icon: <Route className="h-4 w-4" />, badge: routes.length },
    { id: 'attendance', label: 'Attendance', icon: <ClipboardCheck className="h-4 w-4" /> },
    { id: 'fees', label: 'Fee Management', icon: <CreditCard className="h-4 w-4" /> },
    { id: 'monitoring', label: 'Live Monitoring', icon: <MapPin className="h-4 w-4" /> },
    { id: 'announcements', label: 'Announcements', icon: <Megaphone className="h-4 w-4" /> },
  ];

  const liveBusMarkers = monitoring
    .filter((b) => b.liveLocation)
    .map((b) => ({
      busId: b.id,
      busNumber: b.bus_number,
      routeCode: b.route_code,
      status: b.current_status,
      latitude: b.liveLocation.latitude,
      longitude: b.liveLocation.longitude,
      speedKmh: b.liveLocation.speed_kmh,
      etaMinutes: b.liveLocation.eta_minutes,
      recordedAt: b.liveLocation.recorded_at,
    }));

  const selectedRouteStops =
    routes.find((r) => r.id === studentForm.routeId)?.stops || [];

  return (
    <Layout
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      title="Transport Admin Console"
      subtitle="Rathinam Technical Campus • Enterprise Fleet & Student Operations"
      realtimeConnected={realtimeConnected}
    >
      {toast && (
        <div
          className={`mb-5 rounded-xl border p-3.5 text-sm font-medium ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {toast.text}
        </div>
      )}

      {dash?.metrics?.demoCount > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-600" />
            <span>
              <strong>Demo Dataset Active:</strong> {dash.metrics.demoCount} sample Rathinam students are loaded.
              You can clear demo data anytime to onboard real college records.
            </span>
          </div>
          <button
            onClick={handleClearDemoData}
            className="rounded-lg bg-amber-700 px-3 py-1.5 font-semibold text-white hover:bg-amber-800"
          >
            Clear Demo Data
          </button>
        </div>
      )}

      {/* OVERVIEW & CHARTS */}
      {activeTab === 'overview' && dash && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Total Students</p>
              <p className="mt-1 text-3xl font-extrabold text-navy-900">{dash.metrics.totalStudents}</p>
              <p className="mt-1 text-xs text-slate-500">
                {dash.metrics.totalBuses} Buses • {dash.metrics.activeRoutes} Active Routes
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Today's Attendance</p>
              <p className="mt-1 text-3xl font-extrabold text-emerald-600">
                {dash.metrics.presentToday}{' '}
                <span className="text-base font-semibold text-rose-500">/ {dash.metrics.absentToday} Absent</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">QR-verified boarding</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Total Fee Collection</p>
              <p className="mt-1 text-3xl font-extrabold text-navy-900">
                ₹{Number(dash.metrics.totalCollection).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-emerald-600">Verified payments</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Pending Bus Fees</p>
              <p className="mt-1 text-3xl font-extrabold text-rose-600">
                ₹{Number(dash.metrics.pendingFees).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">Outstanding balance</p>
            </div>
          </div>

          {/* Date Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-bold text-navy-900">Analytics Date Filter:</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5"
              />
              <span>to</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5"
              />
              <button
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
                className="rounded-lg bg-slate-100 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-200"
              >
                Reset
              </button>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => downloadCsv(`/admin/attendance/export?date=${attDate}`, `attendance-${attDate}.csv`)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export Attendance CSV
              </button>
              <button
                onClick={() => downloadCsv('/admin/fees/export', 'financial-report.csv')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
              >
                <Download className="h-3.5 w-3.5" />
                Export Fees CSV
              </button>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="mb-4 text-sm font-bold text-navy-900">Daily Attendance Trend</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dash.charts.dailyAttendanceChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="present" name="Present" fill="#0284c7" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="absent" name="Absent" fill="#e11d48" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="mb-4 text-sm font-bold text-navy-900">Bus Occupancy vs Capacity</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dash.charts.busOccupancy}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="busNumber" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="assignedCount" name="Assigned Students" fill="#0f2042" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="capacity" name="Bus Capacity" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="mb-4 text-sm font-bold text-navy-900">Route-wise Student Distribution</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={dash.charts.routeWiseCounts}
                      dataKey="studentCount"
                      nameKey="routeCode"
                      cx="50%"
                      cy="50%"
                      outerRadius={85}
                      label
                    >
                      {dash.charts.routeWiseCounts.map((_: unknown, idx: number) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="mb-4 text-sm font-bold text-navy-900">Fee Collection vs Pending</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dash.charts.feeStatusChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="paidAmount" name="Collected (₹)" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="pendingAmount" name="Pending (₹)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STUDENT MANAGEMENT */}
      {activeTab === 'students' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search reg no, name, dept..."
                  className="rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-sky-500 focus:outline-none"
                />
              </div>
              <select
                value={studentRouteFilter}
                onChange={(e) => setStudentRouteFilter(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">All Routes</option>
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.route_code} — {r.route_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50">
                <Upload className="h-4 w-4" />
                Upload CSV
                <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
              </label>
              <button
                onClick={() => {
                  setEditingStudent(null);
                  setStudentForm({
                    fullName: '',
                    email: '',
                    phone: '',
                    registerNumber: '',
                    department: 'CSE',
                    yearOfStudy: 1,
                    busId: buses[0]?.id || '',
                    routeId: routes[0]?.id || '',
                    boardingStopId: '',
                    totalFee: 24000,
                  });
                  setShowStudentModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800"
              >
                <Plus className="h-4 w-4" />
                Add Student
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Reg No</th>
                  <th className="px-4 py-3">Name & Dept</th>
                  <th className="px-4 py-3">Bus & Route</th>
                  <th className="px-4 py-3">Stop</th>
                  <th className="px-4 py-3">Fee Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-navy-900">{s.register_number}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{s.full_name}</p>
                      <p className="text-xs text-slate-500">
                        {s.department} • Yr {s.year_of_study} • {s.email}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-semibold text-navy-900">{s.bus_number || 'Unassigned'}</span>{' '}
                      <span className="text-slate-500">({s.route_code || '-'})</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{s.stop_name || '-'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          s.fee_status === 'PAID'
                            ? 'bg-emerald-100 text-emerald-700'
                            : s.fee_status === 'PARTIAL'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {s.fee_status || 'PENDING'} (₹{Number(s.pending_amount || 0).toLocaleString()} due)
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => {
                          setEditingStudent(s);
                          setStudentForm({
                            fullName: s.full_name,
                            email: s.email,
                            phone: s.phone || '',
                            registerNumber: s.register_number,
                            department: s.department,
                            yearOfStudy: s.year_of_study,
                            busId: s.bus_id || '',
                            routeId: s.route_id || '',
                            boardingStopId: s.boarding_stop_id || '',
                            totalFee: s.total_fee || 24000,
                          });
                          setShowStudentModal(true);
                        }}
                        className="mr-2 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy-900"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteStudent(s.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BUS MANAGEMENT */}
      {activeTab === 'buses' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <form onSubmit={handleAddBus} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm h-fit">
            <h3 className="text-base font-bold text-navy-900">Add New Bus</h3>
            <input
              required
              placeholder="Bus Number (e.g. RTC-05)"
              value={busForm.busNumber}
              onChange={(e) => setBusForm({ ...busForm, busNumber: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Registration (e.g. TN-38-CQ-4105)"
              value={busForm.registrationNumber}
              onChange={(e) => setBusForm({ ...busForm, registrationNumber: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="number"
              required
              placeholder="Capacity"
              value={busForm.capacity}
              onChange={(e) => setBusForm({ ...busForm, capacity: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              placeholder="Model (e.g. Ashok Leyland)"
              value={busForm.model}
              onChange={(e) => setBusForm({ ...busForm, model: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <select
              value={busForm.driverId}
              onChange={(e) => setBusForm({ ...busForm, driverId: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Assign Driver (Optional)</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name} ({d.license_number})
                </option>
              ))}
            </select>
            <button type="submit" className="w-full rounded-xl bg-navy-900 py-2.5 text-sm font-semibold text-white">
              Add Bus
            </button>
          </form>

          <div className="space-y-3 lg:col-span-2">
            {buses.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-extrabold text-navy-900">{b.bus_number}</span>
                    <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-bold uppercase text-sky-800">
                      {b.current_status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {b.registration_number} • {b.model || 'Standard Coach'} • Capacity: {b.assigned_students}/{b.capacity}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    Driver: <strong>{b.driver_name || 'Unassigned'}</strong> • Route:{' '}
                    <strong>{b.route_code || 'Unassigned'}</strong>
                  </p>
                </div>
                <button
                  onClick={() => handleDeleteBus(b.id)}
                  className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ROUTES & STOPS */}
      {activeTab === 'routes' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6">
            <form onSubmit={handleAddRoute} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-base font-bold text-navy-900">Create Route</h3>
              <input
                required
                placeholder="Route Code (e.g. R-05)"
                value={routeForm.routeCode}
                onChange={(e) => setRouteForm({ ...routeForm, routeCode: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Route Name"
                value={routeForm.routeName}
                onChange={(e) => setRouteForm({ ...routeForm, routeName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Origin"
                value={routeForm.origin}
                onChange={(e) => setRouteForm({ ...routeForm, origin: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="time"
                  value={routeForm.morningDeparture}
                  onChange={(e) => setRouteForm({ ...routeForm, morningDeparture: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  type="time"
                  value={routeForm.eveningDeparture}
                  onChange={(e) => setRouteForm({ ...routeForm, eveningDeparture: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <select
                value={routeForm.assignedBusId}
                onChange={(e) => setRouteForm({ ...routeForm, assignedBusId: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Assign Bus</option>
                {buses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bus_number}
                  </option>
                ))}
              </select>
              <button type="submit" className="w-full rounded-xl bg-navy-900 py-2.5 text-sm font-semibold text-white">
                Create Route
              </button>
            </form>

            <form onSubmit={handleAddStop} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-base font-bold text-navy-900">Add Stop to Route</h3>
              <select
                required
                value={stopForm.routeId}
                onChange={(e) => setStopForm({ ...stopForm, routeId: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Select Route</option>
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.route_code} — {r.route_name}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Stop Name"
                value={stopForm.stopName}
                onChange={(e) => setStopForm({ ...stopForm, stopName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={1}
                  placeholder="Order"
                  value={stopForm.stopOrder}
                  onChange={(e) => setStopForm({ ...stopForm, stopOrder: Number(e.target.value) })}
                  className="rounded-xl border border-slate-200 px-2.5 py-2 text-sm"
                />
                <input
                  type="time"
                  value={stopForm.pickupTime}
                  onChange={(e) => setStopForm({ ...stopForm, pickupTime: e.target.value })}
                  className="rounded-xl border border-slate-200 px-2 py-2 text-sm"
                />
                <input
                  type="time"
                  value={stopForm.dropTime}
                  onChange={(e) => setStopForm({ ...stopForm, dropTime: e.target.value })}
                  className="rounded-xl border border-slate-200 px-2 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="any"
                  placeholder="Lat"
                  value={stopForm.latitude}
                  onChange={(e) => setStopForm({ ...stopForm, latitude: Number(e.target.value) })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  step="any"
                  placeholder="Lng"
                  value={stopForm.longitude}
                  onChange={(e) => setStopForm({ ...stopForm, longitude: Number(e.target.value) })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <button type="submit" className="w-full rounded-xl bg-sky-500 py-2.5 text-sm font-semibold text-white">
                Add Stop
              </button>
            </form>
          </div>

          <div className="space-y-4 lg:col-span-2">
            {routes.map((r) => (
              <div key={r.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-base font-bold text-navy-900">
                      {r.route_code}: {r.route_name}
                    </h4>
                    <p className="text-xs text-slate-500">
                      Bus: {r.bus_number || 'Unassigned'} • {r.student_count} students • {r.morning_departure} AM /{' '}
                      {r.evening_departure} PM
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {r.stops?.map((st: any) => (
                    <span
                      key={st.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs"
                    >
                      <strong className="text-navy-900">{st.stop_order}.</strong> {st.stop_name} ({st.pickup_time})
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ATTENDANCE MANAGEMENT */}
      {activeTab === 'attendance' && (
        <div className="space-y-6">
          {/* Admin QR Code Generation & Session Control */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <QrCode className="h-5 w-5 text-sky-600" />
                <div>
                  <h3 className="text-sm font-bold text-navy-900">Trip QR Session Generator (Admin Control)</h3>
                  <p className="text-xs text-slate-500">
                    Generate Morning or Evening boarding QR codes or close an active session.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={adminQrBusId || buses[0]?.id || ''}
                  onChange={(e) => setAdminQrBusId(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                >
                  {buses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bus_number} ({b.route_code || 'No Route'})
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => handleAdminGenerateQr('morning')}
                  className="rounded-xl bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800"
                >
                  Generate Morning Trip QR
                </button>
                <button
                  onClick={() => handleAdminGenerateQr('evening')}
                  className="rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-600"
                >
                  Generate Evening Trip QR
                </button>
                <button
                  onClick={handleAdminCloseQr}
                  className="rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  Close Session
                </button>
              </div>
            </div>

            {adminActiveQr && (
              <div className="mt-4 flex flex-wrap items-center gap-5 rounded-xl border border-sky-200 bg-sky-50/50 p-4">
                <div className="rounded-xl border-2 border-navy-900 bg-white p-2">
                  <QRCodeSVG value={adminActiveQr.token} size={110} />
                </div>
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-navy-900">
                    {adminActiveQr.busNumber} ({adminActiveQr.routeCode}) —{' '}
                    <span className="uppercase text-sky-700">{adminActiveQr.tripType} TRIP</span>
                  </p>
                  <p className="font-mono text-slate-700">Token: {adminActiveQr.token}</p>
                  <p className="text-slate-500">
                    Session ID: {adminActiveQr.id} • Date: {adminActiveQr.sessionDate}
                  </p>
                  <p className="text-slate-500">
                    Expires: {new Date(adminActiveQr.expiresAt).toLocaleTimeString()}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
              />
              <select
                value={attTripFilter}
                onChange={(e) => setAttTripFilter(e.target.value as 'all' | 'morning' | 'evening')}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
              >
                <option value="all">Both Trips</option>
                <option value="morning">Morning Trip</option>
                <option value="evening">Evening Trip</option>
              </select>
              <select
                value={attBusFilter}
                onChange={(e) => setAttBusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
              >
                <option value="">All Buses</option>
                {buses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bus_number}
                  </option>
                ))}
              </select>
              <select
                value={attRouteFilter}
                onChange={(e) => setAttRouteFilter(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
              >
                <option value="">All Routes</option>
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.route_code}
                  </option>
                ))}
              </select>
              <select
                value={attStatusFilter}
                onChange={(e) => setAttStatusFilter(e.target.value as 'all' | 'PRESENT' | 'ABSENT' | 'PENDING')}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
              >
                <option value="all">All Statuses</option>
                <option value="PRESENT">PRESENT</option>
                <option value="ABSENT">ABSENT</option>
                <option value="PENDING">PENDING</option>
              </select>
              <input
                type="text"
                value={attSearch}
                onChange={(e) => setAttSearch(e.target.value)}
                placeholder="Search register number..."
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <button
              onClick={() => downloadCsv(`/admin/attendance/export?date=${attDate}`, `attendance-${attDate}.csv`)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Reg No</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Bus / Route</th>
                  <th className="px-4 py-3">Morning Trip</th>
                  <th className="px-4 py-3">Evening Trip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attendance.map((a) => (
                  <tr key={a.student_id}>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-navy-900">{a.register_number}</td>
                    <td className="px-4 py-3 font-medium">{a.full_name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {a.bus_number || '-'} ({a.route_code || '-'})
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            a.morning_status === 'PRESENT'
                              ? 'bg-emerald-100 text-emerald-700'
                              : a.morning_status === 'ABSENT'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {a.morning_status}
                        </span>
                        <select
                          aria-label="Correct Morning Attendance"
                          value={a.morning_status}
                          onChange={(e) => handleCorrectAttendance(a.student_id, 'morning', e.target.value)}
                          className="rounded-lg border border-slate-200 px-1.5 py-0.5 text-[11px] text-slate-600"
                        >
                          <option value="PENDING">PENDING</option>
                          <option value="PRESENT">PRESENT</option>
                          <option value="ABSENT">ABSENT</option>
                        </select>
                      </div>
                      {a.morning_scanned_at && (
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {new Date(a.morning_scanned_at).toLocaleTimeString()}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            a.evening_status === 'PRESENT'
                              ? 'bg-emerald-100 text-emerald-700'
                              : a.evening_status === 'ABSENT'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {a.evening_status}
                        </span>
                        <select
                          aria-label="Correct Evening Attendance"
                          value={a.evening_status}
                          onChange={(e) => handleCorrectAttendance(a.student_id, 'evening', e.target.value)}
                          className="rounded-lg border border-slate-200 px-1.5 py-0.5 text-[11px] text-slate-600"
                        >
                          <option value="PENDING">PENDING</option>
                          <option value="PRESENT">PRESENT</option>
                          <option value="ABSENT">ABSENT</option>
                        </select>
                      </div>
                      {a.evening_scanned_at && (
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {new Date(a.evening_scanned_at).toLocaleTimeString()}
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* FEE MANAGEMENT */}
      {activeTab === 'fees' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={() => downloadCsv('/admin/fees/export', 'financial-report.csv')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white"
            >
              <Download className="h-4 w-4" />
              Export Financial Report CSV
            </button>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Reg No</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Total Fee</th>
                  <th className="px-4 py-3">Paid</th>
                  <th className="px-4 py-3">Pending</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fees.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-navy-900">{f.register_number}</td>
                    <td className="px-4 py-3 font-medium">{f.full_name}</td>
                    <td className="px-4 py-3">₹{Number(f.total_fee).toLocaleString()}</td>
                    <td className="px-4 py-3 text-emerald-700 font-semibold">₹{Number(f.amount_paid).toLocaleString()}</td>
                    <td className="px-4 py-3 text-rose-600 font-semibold">₹{Number(f.pending_amount).toLocaleString()}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          f.status === 'PAID'
                            ? 'bg-emerald-100 text-emerald-700'
                            : f.status === 'PARTIAL'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {f.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => {
                          setPaymentModal(f);
                          setPaymentForm({
                            amount: f.pending_amount > 0 ? f.pending_amount : 5000,
                            paymentMethod: 'UPI',
                            transactionRef: '',
                            notes: '',
                          });
                        }}
                        className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-600"
                      >
                        Record Payment
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LIVE BUS MONITORING */}
      {activeTab === 'monitoring' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-base font-bold text-navy-900">
              Fleet Live Map ({liveBusMarkers.length} Active GPS Broadcasts)
            </h3>
            <BusMap liveBuses={liveBusMarkers} heightClass="h-[420px]" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {monitoring.map((b) => (
              <div key={b.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-navy-900">{b.bus_number}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      b.current_status === 'on_route'
                        ? 'bg-emerald-100 text-emerald-700'
                        : b.current_status === 'delayed'
                        ? 'bg-amber-100 text-amber-700'
                        : b.current_status === 'breakdown'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {b.current_status.replace('_', ' ')}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{b.route_code ? `${b.route_code}: ${b.route_name}` : 'No route'}</p>
                <p className="mt-1 text-xs text-slate-600">Driver: {b.driver_name || 'Unassigned'}</p>
                <p className="mt-2 text-[11px] text-slate-400">
                  {b.liveLocation
                    ? `Updated ${new Date(b.liveLocation.recorded_at).toLocaleTimeString()}`
                    : 'No active GPS trip'}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ANNOUNCEMENTS & AUDIT LOGS */}
      {activeTab === 'announcements' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={handleCreateAnnouncement} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm h-fit">
            <h3 className="text-base font-bold text-navy-900">Broadcast Announcement</h3>
            <input
              required
              placeholder="Announcement Title"
              value={annForm.title}
              onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <textarea
              required
              rows={3}
              placeholder="Message to students or drivers..."
              value={annForm.message}
              onChange={(e) => setAnnForm({ ...annForm, message: e.target.value })}
              className="w-full rounded-xl border border-slate-200 p-3 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={annForm.priority}
                onChange={(e) => setAnnForm({ ...annForm, priority: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="normal">Normal Priority</option>
                <option value="high">High Priority</option>
                <option value="urgent">Urgent</option>
              </select>
              <select
                value={annForm.targetType}
                onChange={(e) => setAnnForm({ ...annForm, targetType: e.target.value, targetId: '' })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="all">All Students</option>
                <option value="route">Selected Route</option>
                <option value="bus">Selected Bus</option>
                <option value="drivers">All Drivers</option>
              </select>
            </div>
            {annForm.targetType === 'route' && (
              <select
                required
                value={annForm.targetId}
                onChange={(e) => setAnnForm({ ...annForm, targetId: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Select Route</option>
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.route_code} — {r.route_name}
                  </option>
                ))}
              </select>
            )}
            {annForm.targetType === 'bus' && (
              <select
                required
                value={annForm.targetId}
                onChange={(e) => setAnnForm({ ...annForm, targetId: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Select Bus</option>
                {buses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bus_number}
                  </option>
                ))}
              </select>
            )}
            <button type="submit" className="w-full rounded-xl bg-navy-900 py-2.5 text-sm font-semibold text-white">
              Send Notification & Publish
            </button>
          </form>

          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="mb-3 text-base font-bold text-navy-900">Published Announcements</h3>
              <div className="space-y-3">
                {announcements.map((a) => (
                  <div key={a.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-xs">
                    <div className="flex justify-between font-bold text-navy-900">
                      <span>{a.title}</span>
                      <span className="uppercase text-sky-600">{a.target_type}</span>
                    </div>
                    <p className="mt-1 text-slate-600">{a.message}</p>
                  </div>
                ))}
              </div>
            </div>

            {dash?.auditLogs && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="mb-3 text-base font-bold text-navy-900">Security Audit Trail</h3>
                <div className="max-h-60 space-y-2 overflow-y-auto text-xs">
                  {dash.auditLogs.map((log: any) => (
                    <div key={log.id} className="flex justify-between border-b border-slate-100 pb-1.5">
                      <span>
                        <strong className="text-navy-900">{log.action}</strong> ({log.entity_type}) by{' '}
                        {log.actor_name || log.actor_role}
                      </span>
                      <span className="text-slate-400">{new Date(log.created_at).toLocaleTimeString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STUDENT MODAL */}
      {showStudentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveStudent}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-3"
          >
            <h3 className="text-lg font-bold text-navy-900">
              {editingStudent ? 'Edit Student' : 'Add New Student'}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                placeholder="Full Name"
                value={studentForm.fullName}
                onChange={(e) => setStudentForm({ ...studentForm, fullName: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Register Number"
                value={studentForm.registerNumber}
                onChange={(e) => setStudentForm({ ...studentForm, registerNumber: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="email"
                required
                placeholder="College Email"
                value={studentForm.email}
                onChange={(e) => setStudentForm({ ...studentForm, email: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                placeholder="Phone"
                value={studentForm.phone}
                onChange={(e) => setStudentForm({ ...studentForm, phone: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Department"
                value={studentForm.department}
                onChange={(e) => setStudentForm({ ...studentForm, department: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={1}
                max={5}
                required
                placeholder="Year"
                value={studentForm.yearOfStudy}
                onChange={(e) => setStudentForm({ ...studentForm, yearOfStudy: Number(e.target.value) })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <select
                value={studentForm.busId}
                onChange={(e) => setStudentForm({ ...studentForm, busId: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Select Bus</option>
                {buses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bus_number}
                  </option>
                ))}
              </select>
              <select
                value={studentForm.routeId}
                onChange={(e) => setStudentForm({ ...studentForm, routeId: e.target.value, boardingStopId: '' })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Select Route</option>
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.route_code} — {r.route_name}
                  </option>
                ))}
              </select>
            </div>
            <select
              value={studentForm.boardingStopId}
              onChange={(e) => setStudentForm({ ...studentForm, boardingStopId: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Select Boarding Stop</option>
              {selectedRouteStops.map((st: any) => (
                <option key={st.id} value={st.id}>
                  {st.stop_order}. {st.stop_name} ({st.pickup_time})
                </option>
              ))}
            </select>
            {!editingStudent && (
              <input
                type="number"
                placeholder="Total Bus Fee (INR)"
                value={studentForm.totalFee}
                onChange={(e) => setStudentForm({ ...studentForm, totalFee: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowStudentModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold"
              >
                Cancel
              </button>
              <button type="submit" className="rounded-xl bg-navy-900 px-5 py-2 text-sm font-semibold text-white">
                Save Student
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PAYMENT MODAL */}
      {paymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleRecordPayment} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-navy-900">Record Fee Payment</h3>
            <p className="text-xs text-slate-600">
              {paymentModal.full_name} ({paymentModal.register_number}) — Pending: ₹
              {Number(paymentModal.pending_amount).toLocaleString()}
            </p>
            <input
              type="number"
              min={1}
              required
              value={paymentForm.amount}
              onChange={(e) => setPaymentForm({ ...paymentForm, amount: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              placeholder="Amount (INR)"
            />
            <select
              value={paymentForm.paymentMethod}
              onChange={(e) => setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
              <option value="NET_BANKING">Net Banking</option>
              <option value="CASH">Cash</option>
              <option value="CHALLAN">Bank Challan</option>
            </select>
            <input
              placeholder="Transaction Reference (optional)"
              value={paymentForm.transactionRef}
              onChange={(e) => setPaymentForm({ ...paymentForm, transactionRef: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPaymentModal(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold"
              >
                Cancel
              </button>
              <button type="submit" className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white">
                Confirm & Generate Receipt
              </button>
            </div>
          </form>
        </div>
      )}

      <AiAssistant />
    </Layout>
  );
}
