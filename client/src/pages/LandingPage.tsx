import React, { useEffect, useState } from 'react';
import {
  Bus,
  QrCode,
  MapPin,
  CreditCard,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  Clock,
  GraduationCap,
  Shield,
  Truck,
  Phone,
  Mail,
} from 'lucide-react';
import { BusMap, type MapStop } from '../components/BusMap';
import type { UserRole } from '../context/AuthContext';

interface PublicOverview {
  campus: string;
  totalBuses: number;
  activeRoutes: number;
  routes: Array<{
    id: string;
    route_code: string;
    route_name: string;
    origin: string;
    destination: string;
    morning_departure: string;
    evening_departure: string;
    estimated_duration_mins: number;
    distance_km: number;
    bus_number: string | null;
    stops: MapStop[];
  }>;
}

interface LandingPageProps {
  onOpenLogin: (role: UserRole) => void;
}

export function LandingPage({ onOpenLogin }: LandingPageProps) {
  const [overview, setOverview] = useState<PublicOverview | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<string>('');

  useEffect(() => {
    fetch('/api/public/overview')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: PublicOverview | null) => {
        if (data) {
          setOverview(data);
          if (data.routes.length > 0) setSelectedRouteId(data.routes[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const selectedRoute = overview?.routes.find((r) => r.id === selectedRouteId) || overview?.routes[0];

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-white shadow-md">
              <Bus className="h-5 w-5 text-sky-400" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-navy-900">BUSMIND AI</span>
              <p className="text-[11px] font-medium text-slate-500">Rathinam Technical Campus</p>
            </div>
          </div>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            <a href="#features" className="hover:text-navy-900">Features</a>
            <a href="#routes" className="hover:text-navy-900">Campus Routes</a>
            <a href="#how-it-works" className="hover:text-navy-900">QR Boarding</a>
            <a href="#portals" className="hover:text-navy-900">Portals</a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onOpenLogin('student')}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 sm:text-sm"
            >
              Student Login
            </button>
            <button
              onClick={() => onOpenLogin('admin')}
              className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-navy-800 sm:text-sm"
            >
              Admin Console
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-navy-950 via-navy-900 to-navy-800 py-16 text-white sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div className="space-y-6">
              <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/10 px-3.5 py-1 text-xs font-semibold text-sky-300">
                <Sparkles className="h-3.5 w-3.5" />
                Official Campus Transport Platform • Coimbatore
              </span>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
                Smart, Safe & Real-Time College Bus Management
              </h1>
              <p className="text-base leading-relaxed text-slate-300 sm:text-lg">
                BUSMIND AI connects Rathinam Technical Campus students, drivers, and transport
                administrators with live OpenStreetMap GPS tracking, cryptographic QR boarding
                attendance, and transparent fee management.
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  onClick={() => onOpenLogin('student')}
                  className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-sky-500/25 transition hover:bg-sky-400"
                >
                  <GraduationCap className="h-4 w-4" />
                  Launch Student Portal
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  onClick={() => onOpenLogin('driver')}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
                >
                  <Truck className="h-4 w-4" />
                  Driver App
                </button>
              </div>
            </div>

            {/* Live Fleet Summary Card */}
            <div className="rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur-md">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                    Rathinam Fleet Overview
                  </p>
                  <p className="mt-0.5 text-lg font-bold">Eachanari Campus Network</p>
                </div>
                <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
                  Live Database
                </span>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-4 text-center">
                <div className="rounded-xl bg-navy-950/50 p-4">
                  <p className="text-2xl font-extrabold text-sky-400">{overview?.totalBuses ?? 4}</p>
                  <p className="mt-1 text-xs text-slate-300">Active Buses</p>
                </div>
                <div className="rounded-xl bg-navy-950/50 p-4">
                  <p className="text-2xl font-extrabold text-sky-400">{overview?.activeRoutes ?? 4}</p>
                  <p className="mt-1 text-xs text-slate-300">Coimbatore Routes</p>
                </div>
                <div className="rounded-xl bg-navy-950/50 p-4">
                  <p className="text-2xl font-extrabold text-emerald-400">QR</p>
                  <p className="mt-1 text-xs text-slate-300">Zero-Proxy Scan</p>
                </div>
              </div>
              <div className="mt-5 space-y-2 text-xs text-slate-300">
                <p>• Gandhipuram, RS Puram, Peelamedu & Pollachi corridors</p>
                <p>• Real-time trip-gated GPS & instant delay/breakdown alerts</p>
                <p>• Role-isolated Student, Driver & Admin dashboards</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-16 sm:py-20 bg-slate-50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-3xl font-extrabold text-navy-900">Enterprise Campus Transport Features</h2>
            <p className="mt-2 text-sm text-slate-600 sm:text-base">
              Built end-to-end with real authentication, database persistence, and live updates.
            </p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: <MapPin className="h-6 w-6 text-sky-600" />,
                title: 'Live OpenStreetMap Tracking',
                desc: 'Track authorized driver GPS broadcasts during active trips with route stops and ETAs.',
              },
              {
                icon: <QrCode className="h-6 w-6 text-sky-600" />,
                title: 'QR Boarding Attendance',
                desc: 'Attendance defaults to ABSENT and flips to PRESENT only after time-limited bus QR verification.',
              },
              {
                icon: <CreditCard className="h-6 w-6 text-sky-600" />,
                title: 'Fee & Receipt Management',
                desc: 'Track total fee, paid amount, pending balance, and download verified transport fee receipts.',
              },
              {
                icon: <ShieldCheck className="h-6 w-6 text-sky-600" />,
                title: 'Strict Role Isolation',
                desc: 'Separate portals for Students, Drivers, and Admins with JWT + role-based API protection.',
              },
              {
                icon: <Clock className="h-6 w-6 text-sky-600" />,
                title: 'Instant Delay & Breakdown Alerts',
                desc: 'Drivers can report delays or breakdowns in one tap, immediately notifying affected students.',
              },
              {
                icon: <Sparkles className="h-6 w-6 text-sky-600" />,
                title: 'BUSMIND AI Assistant',
                desc: 'Role-scoped AI assistant for route lookups, fee explanations, and fleet occupancy insights.',
              },
            ].map((f, i) => (
              <div key={i} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-50">
                  {f.icon}
                </div>
                <h3 className="mt-4 text-base font-bold text-navy-900">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Routes & Map Section */}
      <section id="routes" className="py-16 sm:py-20 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-3xl font-extrabold text-navy-900">Coimbatore Bus Routes & Stops</h2>
              <p className="mt-1 text-sm text-slate-600">
                Select a route to inspect pickup timings and interactive OpenStreetMap stops.
              </p>
            </div>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-3">
            <div className="space-y-3">
              {overview?.routes.map((r) => {
                const active = r.id === selectedRoute?.id;
                return (
                  <button
                    key={r.id}
                    onClick={() => setSelectedRouteId(r.id)}
                    className={`w-full rounded-2xl border p-4 text-left transition ${
                      active
                        ? 'border-navy-900 bg-navy-900 text-white shadow-md'
                        : 'border-slate-200 bg-slate-50 hover:border-sky-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
                        {r.route_code} • {r.bus_number || 'Bus'}
                      </span>
                      <span className={`text-xs ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                        {r.distance_km} km
                      </span>
                    </div>
                    <p className="mt-1 font-bold">{r.route_name}</p>
                    <p className={`mt-1 text-xs ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                      Morning {r.morning_departure} • Evening {r.evening_departure}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-2 space-y-4">
              <BusMap stops={selectedRoute?.stops || []} heightClass="h-[380px]" />
              {selectedRoute && (
                <div className="flex flex-wrap gap-2">
                  {selectedRoute.stops.map((st) => (
                    <span
                      key={st.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-navy-900"
                    >
                      <strong>{st.stop_order}.</strong> {st.stop_name} ({st.pickup_time})
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* How QR Boarding Works + Portals */}
      <section id="how-it-works" className="py-16 bg-slate-50 border-t border-slate-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-center text-3xl font-extrabold text-navy-900">How QR Boarding Works</h2>
          <div className="mt-10 grid gap-6 sm:grid-cols-4">
            {[
              { step: '01', title: 'Driver Starts Trip', desc: 'Driver initiates trip & generates a 10-minute QR code.' },
              { step: '02', title: 'Student Scans QR', desc: 'Student opens QR Attendance in their portal while boarding.' },
              { step: '03', title: 'Backend Verifies', desc: 'Checks bus assignment, QR expiry & prevents duplicate scans.' },
              { step: '04', title: 'Marked PRESENT', desc: 'Student & Admin dashboards update in real time.' },
            ].map((item) => (
              <div key={item.step} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <span className="text-xs font-extrabold text-sky-600">STEP {item.step}</span>
                <h3 className="mt-2 text-base font-bold text-navy-900">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Portals CTA */}
      <section id="portals" className="py-16 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-6 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 p-6 shadow-sm">
              <GraduationCap className="h-8 w-8 text-sky-600" />
              <h3 className="mt-4 text-lg font-bold text-navy-900">Student Portal</h3>
              <p className="mt-1 text-sm text-slate-600">
                View bus pass, track your bus live, scan boarding QR & download fee receipts.
              </p>
              <button
                onClick={() => onOpenLogin('student')}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-800"
              >
                Student Sign In <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 p-6 shadow-sm">
              <Shield className="h-8 w-8 text-sky-600" />
              <h3 className="mt-4 text-lg font-bold text-navy-900">Admin Console</h3>
              <p className="mt-1 text-sm text-slate-600">
                Manage students, buses, routes, fees, CSV imports/exports & live fleet monitoring.
              </p>
              <button
                onClick={() => onOpenLogin('admin')}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-800"
              >
                Admin Sign In <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 p-6 shadow-sm">
              <Truck className="h-8 w-8 text-sky-600" />
              <h3 className="mt-4 text-lg font-bold text-navy-900">Driver Operations</h3>
              <p className="mt-1 text-sm text-slate-600">
                Start/end trips, share live GPS, display boarding QR & report delays.
              </p>
              <button
                onClick={() => onOpenLogin('driver')}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-800"
              >
                Driver Sign In <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-navy-950 py-10 text-slate-300">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div>
            <p className="text-base font-bold text-white">BUSMIND AI — Rathinam Technical Campus</p>
            <p className="mt-1 text-xs text-slate-400">
              Rathinam Techzone, Pollachi Main Road, Eachanari, Coimbatore, Tamil Nadu 641021
            </p>
          </div>
          <div className="flex flex-wrap gap-5 text-xs">
            <span className="flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-sky-400" /> +91 422 404 0900
            </span>
            <span className="flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-sky-400" /> transport.admin@rathinam.in
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
