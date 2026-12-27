import { useEffect, useState } from "react";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import api from "./api/axios";
import type { AuthUser } from "./types/auth";

import SigninForm from "./auth/SigninForm.tsx";
import MainLayout from "./components/layout/MainLayout.tsx";

import AdminDashboard from "./pages/admin/AdminDashboard.tsx";
import EmployeesPage from "./pages/admin/EmployeesPage.tsx";
import DepartmentsPage from "./pages/admin/DepartmentsPage.tsx";
import AdminAttendancePage from "./pages/admin/AdminAttendancePage.tsx";
import AdminLeavesPage from "./pages/admin/AdminLeavesPage.tsx";

import UserDashboard from "./pages/user/UserDashboard.tsx";
import MyAttendancePage from "./pages/user/MyAttendancePage.tsx";
import MyLeavesPage from "./pages/user/MyLeavesPage.tsx";
import ProfilePage from "./pages/shared/ProfilePage.tsx";

const App = () => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const navigate = useNavigate();

  useEffect(() => {
    const verifyUser = async () => {
      try {
        const res = await api.get("/auth/verify");
        setUser(res.data.user);
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    verifyUser();
  }, []);

  const handleLogout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {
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

  const isAdmin = user?.role === "Admin";

  return (
    <>
      <ToastContainer />
      <Routes>
        <Route
          path="/signin"
          element={
            user ? (
              <Navigate to="/dashboard" replace />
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
                onLogout={handleLogout}
              />
            ) : (
              <Navigate to="/signin" replace />
            )
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route
            path="dashboard"
            element={isAdmin ? <AdminDashboard /> : <UserDashboard />}
          />
          <Route
            path="attendance"
            element={isAdmin ? <AdminAttendancePage /> : <MyAttendancePage />}
          />
          <Route
            path="leaves"
            element={isAdmin ? <AdminLeavesPage /> : <MyLeavesPage />}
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
          {isAdmin && (
            <>
              <Route path="employees" element={<EmployeesPage />} />
              <Route path="departments" element={<DepartmentsPage />} />
            </>
          )}
        </Route>

        <Route
          path="*"
          element={<Navigate to={user ? "/dashboard" : "/signin"} replace />}
        />
      </Routes>
    </>
  );
};

export default App;
