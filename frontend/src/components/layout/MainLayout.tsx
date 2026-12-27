import { Outlet, useLocation } from "react-router-dom";
import Sidebar, { adminMenuItems, userMenuItems } from "./Sidebar";
import Header from "./Header";

interface MainLayoutProps {
  role: string;
  userName: string;
  onLogout: () => void;
}

export default function MainLayout({
  role,
  userName,
  onLogout,
}: MainLayoutProps) {
  const location = useLocation();
  const menuItems = role === "Admin" ? adminMenuItems : userMenuItems;

  const activeMenu = menuItems.find((item) =>
    location.pathname.startsWith(item.key)
  );
  const isProfile = location.pathname.startsWith("/profile");
  const pageTitle = isProfile
    ? "My Profile"
    : activeMenu
      ? activeMenu.label
      : "Dashboard";

  return (
    <div className="w-full h-screen overflow-hidden flex bg-slate-100">
      <Sidebar role={role} />

      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <Header title={pageTitle} userName={userName} onLogout={onLogout} />

        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
