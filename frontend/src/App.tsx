import { useEffect, useState } from "react";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import api from "./api/axios";
import type { AuthUser, Role } from "./types/auth";

import SigninForm from "./auth/SigninForm.tsx";
import MainLayout from "./components/layout/MainLayout.tsx";

import AdminDashboard from "./pages/admin/AdminDashboard.tsx";
import EmployeesPage from "./pages/admin/EmployeesPage.tsx";
import DepartmentsPage from "./pages/admin/DepartmentsPage.tsx";
import AdminAttendancePage from "./pages/admin/AdminAttendancePage.tsx";
import AdminLeavesPage from "./pages/admin/AdminLeavesPage.tsx";

import OrgAdminDashboard from "./pages/org-admin/OrgAdminDashboard.tsx";
import BranchesPage from "./pages/org-admin/BranchesPage.tsx";
import PlatformDashboard from "./pages/platform/PlatformDashboard.tsx";

import UserDashboard from "./pages/user/UserDashboard.tsx";
import MyAttendancePage from "./pages/user/MyAttendancePage.tsx";
import MyLeavesPage from "./pages/user/MyLeavesPage.tsx";
import ProfilePage from "./pages/shared/ProfilePage.tsx";

const ADMIN_ROLES: readonly Role[] = ["OrgAdmin", "BranchAdmin"];

function isAdminRole(role?: Role): boolean {
  return role !== undefined && ADMIN_ROLES.includes(role);
}

function getDefaultRoute(role?: Role): string {
  if (role === "PlatformAdmin") return "/platform/organizations";
  if (role === "OrgAdmin") return "/org/dashboard";
  return "/dashboard";
}

const App = () => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const navigate = useNavigate();

  useEffect(() => {
    const verifyUser = async () => {
      try {
        const res = await api.get("/auth/verify");
        setUser(res.data.user ?? null);
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    void verifyUser();
  }, []);

  const handleLogout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // ignore network errors on logout
    } finally {
      localStorage.clear();
      sessionStorage.clear();
      setUser(null);
      navigate("/signin", { replace: true });
    }
  };

  if (loading) {
    return (
      <div className="w-full h-screen flex justify-center items-center bg-slate-100">
        <p className="text-sm font-medium text-slate-600">Checking session...</p>
      </div>
    );
  }

  const role = user?.role;
  const isPlatformAdmin = role === "PlatformAdmin";
  const isTenantAdmin = isAdminRole(role);
  const isOrgAdmin = role === "OrgAdmin";
  const homeRoute = getDefaultRoute(role);

  return (
    <>
      <ToastContainer />
      <Routes>
        <Route
          path="/signin"
          element={
            user ? (
              <Navigate to={homeRoute} replace />
            ) : (
              <SigninForm onAuthSuccess={setUser} />
            )
          }
        />

        <Route
          path="/"
          element={
            user ? (
              <MainLayout
                role={user.role}
                userName={user.name}
                organizationId={user.organizationId}
                branchId={user.branchId}
                onLogout={handleLogout}
              />
            ) : (
              <Navigate to="/signin" replace />
            )
          }
        >
          <Route index element={<Navigate to={homeRoute} replace />} />

          <Route
            path="dashboard"
            element={
              isPlatformAdmin ? (
                <Navigate to="/platform/organizations" replace />
              ) : isOrgAdmin ? (
                <Navigate to="/org/dashboard" replace />
              ) : isTenantAdmin ? (
                <AdminDashboard />
              ) : (
                <UserDashboard />
              )
            }
          />

          <Route
            path="attendance"
            element={
              isPlatformAdmin ? (
                <Navigate to="/platform/organizations" replace />
              ) : isTenantAdmin ? (
                <AdminAttendancePage />
              ) : (
                <MyAttendancePage />
              )
            }
          />

          <Route
            path="leaves"
            element={
              isPlatformAdmin ? (
                <Navigate to="/platform/organizations" replace />
              ) : isTenantAdmin ? (
                <AdminLeavesPage />
              ) : (
                <MyLeavesPage />
              )
            }
          />

          <Route
            path="profile"
            element={
              <ProfilePage
                onProfileUpdate={(newName) =>
                  setUser((prev) => (prev ? { ...prev, name: newName } : null))
                }
              />
            }
          />

          {isTenantAdmin && (
            <>
              <Route path="employees" element={<EmployeesPage />} />
              <Route path="departments" element={<DepartmentsPage />} />
            </>
          )}

          {isOrgAdmin && (
            <>
              <Route path="org/dashboard" element={<OrgAdminDashboard />} />
              <Route path="org/branches" element={<BranchesPage />} />
            </>
          )}

          {isPlatformAdmin && (
            <Route path="platform/organizations" element={<PlatformDashboard />} />
          )}
        </Route>

        <Route
          path="*"
          element={<Navigate to={user ? homeRoute : "/signin"} replace />}
        />
      </Routes>
    </>
  );
};

export default App;