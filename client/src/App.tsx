import React, { useState } from 'react';
import { AuthProvider, useAuth, type UserRole } from './context/AuthContext';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { StudentDashboard } from './pages/StudentDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { DriverDashboard } from './pages/DriverDashboard';

function AppRouter() {
  const { user, loading } = useAuth();
  const [loginRole, setLoginRole] = useState<UserRole | null>(null);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-navy-900 border-t-transparent" />
          <p className="mt-3 text-sm font-semibold text-navy-900">BUSMIND AI</p>
        </div>
      </div>
    );
  }

  if (!user) {
    if (loginRole) {
      return <LoginPage initialRole={loginRole} onBack={() => setLoginRole(null)} />;
    }
    return <LandingPage onOpenLogin={(role) => setLoginRole(role)} />;
  }

  if (user.role === 'admin') return <AdminDashboard />;
  if (user.role === 'driver') return <DriverDashboard />;
  return <StudentDashboard />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}
