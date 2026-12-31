import { NavLink } from "react-router-dom";

export interface MenuItem {
  key: string;
  icon: string;
  label: string;
}

interface SidebarProps {
  role: string;
}

export const platformMenuItems: MenuItem[] = [
  {
    key: "/platform/organizations",
    icon: "",
    label: "Organizations",
  },
];

export const adminMenuItems: MenuItem[] = [
  {
    key: "/dashboard",
    icon: "",
    label: "Dashboard",
  },
  {
    key: "/employees",
    icon: "",
    label: "Employees",
  },
  {
    key: "/departments",
    icon: "",
    label: "Departments",
  },
  {
    key: "/attendance",
    icon: "",
    label: "Attendance",
  },
  {
    key: "/leaves",
    icon: "",
    label: "Leaves",
  },
];

export const branchAdminMenuItems: MenuItem[] = adminMenuItems.filter(
  (item) => item.key !== "/departments"
);

export const userMenuItems: MenuItem[] = [
  {
    key: "/dashboard",
    icon: "",
    label: "Dashboard",
  },
  {
    key: "/attendance",
    icon: "",
    label: "My Attendance",
  },
  {
    key: "/leaves",
    icon: "",
    label: "My Leaves",
  },
];

function Sidebar({ role }: SidebarProps) {
  const menuItems =
    role === "PlatformAdmin"
      ? platformMenuItems
      : role === "OrgAdmin"
        ? adminMenuItems
        : role === "BranchAdmin"
          ? branchAdminMenuItems
          : userMenuItems;

  return (
    <aside className="w-1/5 min-w-60 h-screen flex flex-col bg-slate-900 text-slate-200 border-r border-slate-800">
      <div className="w-full h-20 shrink-0 flex items-center justify-between px-6 bg-slate-950 border-b border-slate-800">
        <span className="text-lg font-bold tracking-tight text-white">
          EMS Portal
        </span>
        <span className="text-xs font-medium uppercase px-2 py-0.5 rounded bg-slate-800 text-slate-300">
          {role}
        </span>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {menuItems.map((item) => (
          <NavLink
            key={item.key}
            to={item.key}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition ${
                isActive
                  ? "bg-blue-600 text-white"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`
            }
          >
            {item.icon && <span>{item.icon}</span>}
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}

export default Sidebar;