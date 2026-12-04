import React, { useEffect, useMemo, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider, CssBaseline, Box, CircularProgress } from '@mui/material';
import { useStore } from './store/useStore';
import { buildTheme } from './utils/theme';
import AppShell from './components/layout/AppShell';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ComputersPage from './pages/ComputersPage';
import ReservationsPage from './pages/ReservationsPage';
import LabReservationsPage from './pages/LabReservationsPage';
import MaintenancePage from './pages/MaintenancePage';
import UsageLogsPage from './pages/UsageLogsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import LaboratoriesPage from './pages/LaboratoriesPage';
import SoftwarePage from './pages/SoftwarePage';
import IncidentsPage from './pages/IncidentsPage';
import UsersPage from './pages/UsersPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';

function BootingScreen() {
  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <CircularProgress />
    </Box>
  );
}

function ProtectedRoute({ children }) {
  const currentUser = useStore((s) => s.currentUser);
  const booting = useStore((s) => s.booting);

  if (booting) return <BootingScreen />;

  return currentUser ? children : <Navigate to="/login" replace />;
}

/** Route level role guard mirroring the sidebar's visibility rules. */
function RequireRole({ roles, children }) {
  const currentUser = useStore((s) => s.currentUser);
  const booting = useStore((s) => s.booting);

  if (booting) return <BootingScreen />;
  if (!currentUser) return <Navigate to="/login" replace />;
  if (!roles.includes(currentUser.role)) return <Navigate to="/dashboard" replace />;

  return children;
}

export default function App() {
  const themeMode = useStore((s) => s.themeMode);
  const bootstrap = useStore((s) => s.bootstrap);
  const theme = useMemo(() => buildTheme(themeMode), [themeMode]);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    bootstrap();
  }, [bootstrap]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="computers" element={<ComputersPage />} />
            <Route path="reservations" element={<ReservationsPage />} />
            <Route
              path="lab-reservations"
              element={
                <RequireRole roles={['staff', 'student', 'admin']}>
                  <LabReservationsPage />
                </RequireRole>
              }
            />
            <Route
              path="maintenance"
              element={
                <RequireRole roles={['admin']}>
                  <MaintenancePage />
                </RequireRole>
              }
            />
            <Route path="logs" element={<RequireRole roles={['admin', 'student']}><UsageLogsPage /></RequireRole>} />
            <Route path="analytics" element={<RequireRole roles={['admin', 'student']}><AnalyticsPage /></RequireRole>} />
            <Route path="laboratories" element={<RequireRole roles={['admin', 'staff']}><LaboratoriesPage /></RequireRole>} />
            <Route path="software" element={<RequireRole roles={['admin']}><SoftwarePage /></RequireRole>} />
            <Route path="incidents" element={<RequireRole roles={['admin', 'student']}><IncidentsPage /></RequireRole>} />
            <Route path="users" element={<RequireRole roles={['admin']}><UsersPage /></RequireRole>} />
          </Route>
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  );
}
