import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { ThemeProvider } from './context/ThemeContext';
import { AppProvider } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { ToastContainer } from './components/ui/ToastContainer';
import { ErrorBoundary } from './components/ui/ErrorBoundary';

import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { DashboardPage } from './pages/DashboardPage';
import { WriteDiaryPage } from './pages/WriteDiaryPage';
import { OnThisDayPage } from './pages/OnThisDayPage';
import { WorkTrackerPage } from './pages/WorkTrackerPage';
import { CalendarPage } from './pages/CalendarPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { SearchPage } from './pages/SearchPage';
import { FinanceTrackerPage } from './pages/FinanceTrackerPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { SettingsPage } from './pages/SettingsPage';

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <ErrorBoundary title="DayTrace encountered a display error">
          <AppProvider>
            <BrowserRouter>
            <Routes>
              {/* Public Auth Routes */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />

              {/* Protected App Routes */}
              <Route
                element={
                  <ProtectedRoute>
                    <AppShell />
                  </ProtectedRoute>
                }
              >
                <Route path="/" element={<DashboardPage />} />
                <Route path="/write" element={<WriteDiaryPage />} />
                <Route path="/write/:entryId" element={<WriteDiaryPage />} />
                <Route path="/on-this-day" element={<OnThisDayPage />} />
                <Route path="/tasks" element={<WorkTrackerPage />} />
                <Route path="/calendar" element={<CalendarPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/search" element={<SearchPage />} />
                <Route
                  path="/finance"
                  element={
                    <ErrorBoundary title="Finance Tracker could not load">
                      <FinanceTrackerPage />
                    </ErrorBoundary>
                  }
                />
                <Route path="/admin" element={<AdminDashboardPage />} />
                <Route path="/admin/members" element={<AdminDashboardPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            <ToastContainer />
          </BrowserRouter>
        </AppProvider>
        </ErrorBoundary>
      </ThemeProvider>
    </MotionConfig>
  );
}
