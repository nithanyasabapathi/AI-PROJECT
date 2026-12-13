import React, { useState } from 'react';
import { Bus, LogOut, Menu, X, ShieldCheck, Radio } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: string | number;
}

interface LayoutProps {
  navItems: NavItem[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  title: string;
  subtitle?: string;
  realtimeConnected?: boolean;
  children: React.ReactNode;
}

export function Layout({
  navItems,
  activeTab,
  onSelectTab,
  title,
  subtitle,
  realtimeConnected,
  children,
}: LayoutProps) {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const roleColors: Record<string, string> = {
    admin: 'bg-sky-500/20 text-sky-200 border-sky-400/30',
    student: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30',
    driver: 'bg-amber-500/20 text-amber-200 border-amber-400/30',
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-navy-900 text-white">
      <div className="flex items-center gap-3 border-b border-navy-800 px-5 py-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500 text-white shadow-lg shadow-sky-500/25">
          <Bus className="h-5 w-5" />
        </div>
        <div>
          <div className="text-base font-bold tracking-tight">BUSMIND AI</div>
          <div className="text-[11px] font-medium text-sky-300">Rathinam Tech Campus</div>
        </div>
      </div>

      <div className="px-4 py-3">
        <div className="rounded-xl bg-navy-800/70 p-3 border border-navy-700/60">
          <div className="flex items-center gap-2.5">
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.fullName}
                className="h-9 w-9 rounded-full border border-sky-400/40 object-cover"
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-700 text-sm font-bold">
                {user?.fullName?.charAt(0)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{user?.fullName}</p>
              <span
                className={`mt-0.5 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                  roleColors[user?.role || 'student']
                }`}
              >
                <ShieldCheck className="h-2.5 w-2.5" />
                {user?.role}
              </span>
            </div>
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
        {navItems.map((item) => {
          const active = item.id === activeTab;
          return (
            <button
              key={item.id}
              onClick={() => {
                onSelectTab(item.id);
                setMobileOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                active
                  ? 'bg-sky-500 text-white shadow-md shadow-sky-500/20'
                  : 'text-slate-300 hover:bg-navy-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge !== 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    active ? 'bg-white/20 text-white' : 'bg-sky-500/20 text-sky-300'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-navy-800 p-4">
        <button
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-navy-700 bg-navy-800/50 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-red-500/20 hover:border-red-400/40 hover:text-red-200"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-72 max-w-[80vw]">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-300 hover:bg-navy-800"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="flex items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-lg font-bold text-navy-900 sm:text-xl">{title}</h1>
                {subtitle && <p className="text-xs text-slate-500 sm:text-sm">{subtitle}</p>}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div
                className={`hidden items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium sm:flex ${
                  realtimeConnected
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-100 text-slate-500'
                }`}
              >
                <Radio className={`h-3.5 w-3.5 ${realtimeConnected ? 'animate-pulse text-emerald-600' : ''}`} />
                {realtimeConnected ? 'Live Sync Active' : 'Connecting...'}
              </div>
              <span className="hidden rounded-full bg-navy-50 px-3 py-1 text-xs font-semibold text-navy-800 md:inline-block">
                Coimbatore, TN
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
