import { Outlet, useLocation } from "react-router-dom";
import Sidebar, {
  adminMenuItems,
  platformMenuItems,
  userMenuItems,
} from "./Sidebar";
import Header from "./Header";

interface MainLayoutProps {
  role: string;
  userName: string;
  organizationId?: string | null;
  branchId?: string | null;
  onLogout: () => void;
}

export default function MainLayout({
  role,
  userName,
  organizationId,
  branchId,
  onLogout,
}: MainLayoutProps) {
  const location = useLocation();

  const menuItems =
    role === "PlatformAdmin"
      ? platformMenuItems
      : role === "OrgAdmin" || role === "BranchAdmin"
        ? adminMenuItems
        : userMenuItems;

  const activeMenu = menuItems.find((item) =>
    location.pathname.startsWith(item.key)
  );
  const isProfile = location.pathname.startsWith("/profile");
  const isPlatformOrgs = location.pathname.startsWith("/platform/organizations");
  const pageTitle = isPlatformOrgs
    ? "Organizations"
    : isProfile
      ? "My Profile"
      : activeMenu
        ? activeMenu.label
        : "Dashboard";

  return (
    <div className="w-full h-screen overflow-hidden flex bg-slate-100">
      <Sidebar role={role} />

      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <Header title={pageTitle} userName={userName} onLogout={onLogout} />

        <main
          className="flex-1 overflow-y-auto p-6"
          data-org-id={organizationId ?? undefined}
          data-branch-id={branchId ?? undefined}
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}