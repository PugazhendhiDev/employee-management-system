import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { Role } from "../../types/auth";

interface HeaderProps {
  title?: string;
  userName: string;
  role?: Role;
  organizationName?: string | null;
  branchName?: string | null;
  onLogout: () => void;
}

const ROLE_LABELS: Record<Role, string> = {
  PlatformAdmin: "Platform Admin",
  OrgAdmin: "Org Admin",
  BranchAdmin: "Branch Admin",
  User: "Employee",
};

function Header({
  title = "Employee Management System",
  userName,
  role,
  organizationName,
  branchName,
  onLogout,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const displayName = userName.trim() || "Account";
  const initial = displayName.charAt(0).toUpperCase();
  const roleLabel = role ? ROLE_LABELS[role] ?? role : null;
  const scopeLabel = [organizationName, branchName].filter(Boolean).join(" · ");

  return (
    <header className="w-full h-20 shrink-0 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-lg font-semibold text-slate-800 truncate">{title}</h1>
        {(roleLabel || scopeLabel) && (
          <p className="text-xs text-slate-500 truncate">
            {roleLabel}
            {roleLabel && scopeLabel ? " · " : ""}
            {scopeLabel}
          </p>
        )}
      </div>

      <div className="flex items-center gap-4 shrink-0">
        <button
          type="button"
          aria-label="Notifications"
          className="relative p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-full transition cursor-pointer"
        >
          <svg
            className="w-5 h-5"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
            />
          </svg>
        </button>

        <div ref={menuRef} className="relative">
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="flex items-center gap-2.5 py-1.5 px-2.5 rounded-lg hover:bg-slate-100 transition cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-sm font-semibold">
              {initial}
            </div>
            <span className="text-sm font-medium text-slate-700 max-w-40 truncate">
              {displayName}
            </span>
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full mt-1.5 w-52 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-50"
            >
              {(roleLabel || scopeLabel) && (
                <div className="px-4 py-2 border-b border-slate-100">
                  {roleLabel && (
                    <p className="text-xs font-semibold text-slate-800">{roleLabel}</p>
                  )}
                  {scopeLabel && (
                    <p className="text-xs text-slate-500 truncate">{scopeLabel}</p>
                  )}
                </div>
              )}

              <Link
                to="/profile"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 transition"
              >
                <span>My Profile</span>
              </Link>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onLogout();
                }}
                className="w-full text-left flex items-center gap-2.5 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 transition cursor-pointer"
              >
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export default Header;