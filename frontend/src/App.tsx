import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { AuthProvider, defaultRouteFor, useAuth } from "./lib/auth";
import { AppShell } from "./components/layout/AppShell";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ProtectedRoute } from "./components/layout/ProtectedRoute";
import { LoginPage } from "./pages/auth/LoginPage";
import { ChangePasswordPage } from "./pages/auth/ChangePasswordPage";
import { NotificationsPage } from "./pages/shared/NotificationsPage";
import { EmergencyContactsPage } from "./pages/shared/EmergencyContactsPage";
import { ProfilePage } from "./pages/shared/ProfilePage";
import { StudentHomePage } from "./pages/student/StudentHomePage";
import { OutpassPage } from "./pages/student/OutpassPage";
import { VisitorsPage } from "./pages/student/VisitorsPage";
import { ComplaintsPage } from "./pages/student/ComplaintsPage";
import { MessPage } from "./pages/student/MessPage";
import { GymPage } from "./pages/student/GymPage";
import { CafePage } from "./pages/student/CafePage";
import { LibraryPage } from "./pages/student/LibraryPage";
import { HealthPage } from "./pages/student/HealthPage";
import { ReportsPage } from "./pages/student/ReportsPage";
import { FeesPage } from "./pages/student/FeesPage";
import { NoticesPage } from "./pages/student/NoticesPage";
import { WardenDashboardPage } from "./pages/warden/WardenDashboardPage";
import { RoomsPage } from "./pages/warden/RoomsPage";
import { StudentsPage } from "./pages/warden/StudentsPage";
import { OutpassApprovalsPage } from "./pages/warden/OutpassApprovalsPage";
import { RollCallPage } from "./pages/warden/RollCallPage";
import { VisitorsManagePage } from "./pages/warden/VisitorsManagePage";
import { ComplaintsBoardPage } from "./pages/warden/ComplaintsBoardPage";
import { NoticesManagePage } from "./pages/warden/NoticesManagePage";
import { FeesManagePage } from "./pages/warden/FeesManagePage";
import { GuardScanPage } from "./pages/guard/GuardScanPage";
import { GuardGateLogPage } from "./pages/guard/GuardGateLogPage";
import { GuardVisitorsPage } from "./pages/guard/GuardVisitorsPage";
import { GuardSosPage } from "./pages/guard/GuardSosPage";
import { StaffBoardPage } from "./pages/staff/StaffBoardPage";
import { ChiefDashboardPage } from "./pages/chief/ChiefDashboardPage";
import { ChiefUsersPage } from "./pages/chief/ChiefUsersPage";
import { ChiefReportsPage, ChiefSettingsPage } from "./pages/chief/ChiefSettingsPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 15_000,
    },
  },
});

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={defaultRouteFor(user)} replace />;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <ErrorBoundary>
          <Routes>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/change-password"
              element={
                <ProtectedRoute allowMustChange>
                  <ChangePasswordPage />
                </ProtectedRoute>
              }
            />

            {/* Shared authenticated pages */}
            <Route
              path="/notifications"
              element={
                <ProtectedRoute>
                  <AppShell>
                    <NotificationsPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/emergency-contacts"
              element={
                <ProtectedRoute>
                  <AppShell>
                    <EmergencyContactsPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <AppShell>
                    <ProfilePage />
                  </AppShell>
                </ProtectedRoute>
              }
            />

            {/* Student routes */}
            <Route
              path="/student"
              element={
                <ProtectedRoute roles={["STUDENT"]}>
                  <AppShell>
                    <StudentHomePage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/outpass"
              element={
                <ProtectedRoute roles={["STUDENT"]}>
                  <AppShell>
                    <OutpassPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/visitors"
              element={
                <ProtectedRoute roles={["STUDENT"]}>
                  <AppShell>
                    <VisitorsPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/complaints"
              element={
                <ProtectedRoute roles={["STUDENT"]}>
                  <AppShell>
                    <ComplaintsPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/mess"
              element={
                <ProtectedRoute roles={["STUDENT"]}>
                  <AppShell>
                    <MessPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/gym"
              element={
                <ProtectedRoute roles={["STUDENT"]}>
                  <AppShell>
                    <GymPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/cafe"
              element={
                <ProtectedRoute roles={["STUDENT"]}>
                  <AppShell>
                    <CafePage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/library"
              element={
                <ProtectedRoute roles={["STUDENT"]}>
                  <AppShell>
                    <LibraryPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/health"
              element={
                <ProtectedRoute roles={["STUDENT"]}>
                  <AppShell>
                    <HealthPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/reports"
              element={
                <ProtectedRoute roles={["STUDENT"]}>
                  <AppShell>
                    <ReportsPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/fees"
              element={
                <ProtectedRoute roles={["STUDENT"]}>
                  <AppShell>
                    <FeesPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/notices"
              element={
                <ProtectedRoute roles={["STUDENT"]}>
                  <AppShell>
                    <NoticesPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />

            {/* Warden & Chief Warden shared operational routes */}
            <Route
              path="/warden"
              element={
                <ProtectedRoute roles={["WARDEN", "CHIEF_WARDEN"]}>
                  <AppShell>
                    <WardenDashboardPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/warden/rooms"
              element={
                <ProtectedRoute roles={["WARDEN", "CHIEF_WARDEN"]}>
                  <AppShell>
                    <RoomsPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/warden/students"
              element={
                <ProtectedRoute roles={["WARDEN", "CHIEF_WARDEN"]}>
                  <AppShell>
                    <StudentsPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/warden/outpasses"
              element={
                <ProtectedRoute roles={["WARDEN", "CHIEF_WARDEN"]}>
                  <AppShell>
                    <OutpassApprovalsPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/warden/roll-call"
              element={
                <ProtectedRoute roles={["WARDEN", "CHIEF_WARDEN"]}>
                  <AppShell>
                    <RollCallPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/warden/visitors"
              element={
                <ProtectedRoute roles={["WARDEN", "CHIEF_WARDEN"]}>
                  <AppShell>
                    <VisitorsManagePage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/warden/complaints"
              element={
                <ProtectedRoute roles={["WARDEN", "CHIEF_WARDEN"]}>
                  <AppShell>
                    <ComplaintsBoardPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/warden/notices"
              element={
                <ProtectedRoute roles={["WARDEN", "CHIEF_WARDEN"]}>
                  <AppShell>
                    <NoticesManagePage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/warden/fees"
              element={
                <ProtectedRoute roles={["WARDEN", "CHIEF_WARDEN"]}>
                  <AppShell>
                    <FeesManagePage />
                  </AppShell>
                </ProtectedRoute>
              }
            />

            {/* Guard routes */}
            <Route
              path="/guard"
              element={
                <ProtectedRoute roles={["GUARD"]}>
                  <AppShell>
                    <GuardScanPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guard/logs"
              element={
                <ProtectedRoute roles={["GUARD"]}>
                  <AppShell>
                    <GuardGateLogPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guard/visitors"
              element={
                <ProtectedRoute roles={["GUARD"]}>
                  <AppShell>
                    <GuardVisitorsPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guard/sos"
              element={
                <ProtectedRoute roles={["GUARD"]}>
                  <AppShell>
                    <GuardSosPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />

            {/* Staff facility board */}
            <Route
              path="/staff"
              element={
                <ProtectedRoute roles={["STAFF"]}>
                  <AppShell>
                    <StaffBoardPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />

            {/* Chief Warden exclusive routes */}
            <Route
              path="/chief"
              element={
                <ProtectedRoute roles={["CHIEF_WARDEN"]}>
                  <AppShell>
                    <ChiefDashboardPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/chief/users"
              element={
                <ProtectedRoute roles={["CHIEF_WARDEN"]}>
                  <AppShell>
                    <ChiefUsersPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/chief/settings"
              element={
                <ProtectedRoute roles={["CHIEF_WARDEN"]}>
                  <AppShell>
                    <ChiefSettingsPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/chief/reports"
              element={
                <ProtectedRoute roles={["CHIEF_WARDEN"]}>
                  <AppShell>
                    <ChiefReportsPage />
                  </AppShell>
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<HomeRedirect />} />
          </Routes>
          </ErrorBoundary>
        </BrowserRouter>
        <Toaster richColors position="top-right" />
      </AuthProvider>
    </QueryClientProvider>
  );
}
export default App;
