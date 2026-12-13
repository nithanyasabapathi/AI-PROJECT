import React, { useState } from 'react';
import { Bus, GraduationCap, Shield, Truck, Lock, Mail, AlertCircle, ArrowRight } from 'lucide-react';
import { useAuth, type UserRole } from '../context/AuthContext';

const ROLE_CONFIG: Record<
  UserRole,
  {
    title: string;
    subtitle: string;
    demoEmail: string;
    demoPass: string;
    icon: React.ReactNode;
  }
> = {
  student: {
    title: 'Student Portal',
    subtitle: 'Access your bus pass, live tracking, QR attendance & fee receipts',
    demoEmail: '721824104001@rathinam.in',
    demoPass: 'Student@123',
    icon: <GraduationCap className="h-4 w-4" />,
  },
  admin: {
    title: 'Admin Console',
    subtitle: 'Manage fleet, routes, students, attendance, fees & analytics',
    demoEmail: 'transport.admin@rathinam.in',
    demoPass: 'Admin@123',
    icon: <Shield className="h-4 w-4" />,
  },
  driver: {
    title: 'Driver App',
    subtitle: 'Start trips, share live GPS, generate boarding QR & report alerts',
    demoEmail: 'driver1@rathinam.in',
    demoPass: 'Driver@123',
    icon: <Truck className="h-4 w-4" />,
  },
};

interface LoginPageProps {
  initialRole?: UserRole;
  onBack?: () => void;
}

export function LoginPage({ initialRole = 'student', onBack }: LoginPageProps) {
  const { login } = useAuth();
  const [role, setRole] = useState<UserRole>(initialRole);
  const [email, setEmail] = useState(ROLE_CONFIG[initialRole].demoEmail);
  const [password, setPassword] = useState(ROLE_CONFIG[initialRole].demoPass);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function selectRole(nextRole: UserRole) {
    setRole(nextRole);
    setEmail(ROLE_CONFIG[nextRole].demoEmail);
    setPassword(ROLE_CONFIG[nextRole].demoPass);
    setError('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password, role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  }

  const cfg = ROLE_CONFIG[role];

  return (
    <div className="flex min-h-screen flex-col lg:flex-row bg-white">
      {/* Left Brand Panel */}
      <div className="relative flex flex-col justify-between bg-navy-900 px-8 py-10 text-white lg:w-5/12 lg:px-14 lg:py-14">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500 shadow-lg shadow-sky-500/30">
              <Bus className="h-6 w-6 text-white" />
            </div>
            <div>
              <span className="text-xl font-extrabold tracking-tight">BUSMIND AI</span>
              <p className="text-xs font-medium text-sky-300">Smart Campus Mobility</p>
            </div>
          </div>

          <div className="mt-12 space-y-4">
            <span className="inline-flex items-center rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-xs font-semibold text-sky-300">
              Rathinam Technical Campus • Coimbatore
            </span>
            <h1 className="text-3xl font-bold leading-tight sm:text-4xl">
              Intelligent College Bus & Fleet Management
            </h1>
            <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
              Real-time GPS tracking, cryptographic QR boarding attendance, transparent fee
              management, and role-isolated transport analytics.
            </p>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-3 gap-3 border-t border-navy-800 pt-6 text-xs">
          <div>
            <p className="font-bold text-sky-300">QR Boarding</p>
            <p className="mt-0.5 text-slate-400">Zero-proxy verification</p>
          </div>
          <div>
            <p className="font-bold text-sky-300">Live Maps</p>
            <p className="mt-0.5 text-slate-400">OpenStreetMap GPS</p>
          </div>
          <div>
            <p className="font-bold text-sky-300">RBAC Security</p>
            <p className="mt-0.5 text-slate-400">3 isolated portals</p>
          </div>
        </div>
      </div>

      {/* Right Login Panel */}
      <div className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-12 sm:px-10">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-200/50 sm:p-9">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="mb-4 text-xs font-semibold text-sky-600 hover:underline"
            >
              ← Back to BUSMIND AI Website
            </button>
          )}
          {/* Role Switcher */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
            {(['student', 'admin', 'driver'] as UserRole[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => selectRole(r)}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold capitalize transition ${
                  role === r
                    ? 'bg-navy-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-navy-900'
                }`}
              >
                {ROLE_CONFIG[r].icon}
                {r}
              </button>
            ))}
          </div>

          <div className="mt-6">
            <h2 className="text-2xl font-bold text-navy-900">{cfg.title}</h2>
            <p className="mt-1 text-sm text-slate-500">{cfg.subtitle}</p>
          </div>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                College Email
              </label>
              <div className="relative mt-1.5">
                <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3.5 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  placeholder="name@rathinam.in"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3.5 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy-900 py-3 text-sm font-semibold text-white shadow-md shadow-navy-900/20 transition hover:bg-navy-800 disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : `Sign in to ${cfg.title}`}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-6 rounded-xl border border-sky-100 bg-sky-50/70 p-3.5 text-xs text-slate-600">
            <p className="font-semibold text-navy-900">Demo Credentials ({role.toUpperCase()})</p>
            <p className="mt-1 font-mono">Email: {cfg.demoEmail}</p>
            <p className="font-mono">Password: {cfg.demoPass}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
