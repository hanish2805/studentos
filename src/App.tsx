import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LandingPage } from './pages/LandingPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { LoginPage } from './pages/auth/LoginPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { SignUpPage } from './pages/auth/SignUpPage';
import { AcademicManagementPage } from './pages/dashboard/AcademicManagementPage';
import { AssignmentManagementPage } from './pages/dashboard/AssignmentManagementPage';
import { AssistantPage } from './pages/dashboard/AssistantPage';
import { CollaborationPage } from './pages/dashboard/CollaborationPage';
import { DashboardHomePage } from './pages/dashboard/DashboardHomePage';
import { ExamManagementPage } from './pages/dashboard/ExamManagementPage';
import { ModulePreviewPage } from './pages/dashboard/ModulePreviewPage';
import { NotificationSettingsPage } from './pages/dashboard/NotificationSettingsPage';
import { NotificationsPage } from './pages/dashboard/NotificationsPage';
import { ProfilePage } from './pages/dashboard/ProfilePage';
import { ProgrammingHubPage } from './pages/dashboard/ProgrammingHubPage';
import { SettingsPage } from './pages/dashboard/SettingsPage';
import { StudyAnalyticsPage } from './pages/dashboard/StudyAnalyticsPage';
import { StudyGoalsPage } from './pages/dashboard/StudyGoalsPage';
import { StudySessionsPage } from './pages/dashboard/StudySessionsPage';

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignUpPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            {/* Protected dashboard routes */}
            <Route
              path="/app"
              element={
                <ProtectedRoute>
                  <DashboardHomePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/modules/study-planner"
              element={
                <ProtectedRoute>
                  <AcademicManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/modules/assignments"
              element={
                <ProtectedRoute>
                  <AssignmentManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/modules/exams"
              element={
                <ProtectedRoute>
                  <ExamManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/modules/exam-prep"
              element={<Navigate to="/app/modules/exams" replace />}
            />
            <Route
              path="/app/modules/study-sessions"
              element={
                <ProtectedRoute>
                  <StudySessionsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/modules/study-analytics"
              element={
                <ProtectedRoute>
                  <StudyAnalyticsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/modules/study-goals"
              element={
                <ProtectedRoute>
                  <StudyGoalsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/modules/notifications"
              element={
                <ProtectedRoute>
                  <NotificationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/modules/notification-settings"
              element={
                <ProtectedRoute>
                  <NotificationSettingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/modules/projects"
              element={
                <ProtectedRoute>
                  <CollaborationPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/modules/programming"
              element={
                <ProtectedRoute>
                  <ProgrammingHubPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/modules/:moduleKey"
              element={
                <ProtectedRoute>
                  <ModulePreviewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/assistant"
              element={
                <ProtectedRoute>
                  <AssistantPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/settings"
              element={
                <ProtectedRoute>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />

            {/* Convenience redirect */}
            <Route path="/dashboard" element={<Navigate to="/app" replace />} />

            {/* 404 */}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
