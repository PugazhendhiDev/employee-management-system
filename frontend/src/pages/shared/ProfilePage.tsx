import { useCallback, useEffect, useState, type FormEvent } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import api from "../../api/axios";
import { formatBusinessDate, TIMEZONE_OPTIONS } from "../../utils/attendance-time";

const TZ_STORAGE_KEY = "ems_display_tz_prefs";

type DisplayTzMode = "auto" | "manual";

interface DisplayTzPrefs {
    mode: DisplayTzMode;
    manualTimeZone: string;
}

function getDeviceTimeZone(): string {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
    } catch {
        return "Asia/Kolkata";
    }
}

function isValidTimeZone(tz: string): boolean {
    try {
        Intl.DateTimeFormat("en-US", { timeZone: tz });
        return true;
    } catch {
        return false;
    }
}

function loadDisplayTzPrefs(fallbackTz?: string): DisplayTzPrefs {
    const deviceTz = getDeviceTimeZone();
    const safeFallback = fallbackTz && isValidTimeZone(fallbackTz) ? fallbackTz : deviceTz;

    try {
        const raw = localStorage.getItem(TZ_STORAGE_KEY);
        if (!raw) return { mode: "auto", manualTimeZone: safeFallback };
        const parsed = JSON.parse(raw) as Partial<DisplayTzPrefs>;
        const mode: DisplayTzMode = parsed.mode === "manual" ? "manual" : "auto";
        const manualTimeZone =
            parsed.manualTimeZone && isValidTimeZone(parsed.manualTimeZone)
                ? parsed.manualTimeZone
                : safeFallback;
        return { mode, manualTimeZone };
    } catch {
        return { mode: "auto", manualTimeZone: safeFallback };
    }
}

interface ProfileData {
    id: string;
    name: string;
    email: string;
    role: string;
    organizationId?: string | null;
    branchId?: string | null;
    organization?: {
        id: string;
        name: string;
        slug?: string;
    } | null;
    branch?: {
        id: string;
        name: string;
        city?: string | null;
        timezone?: string;
    } | null;
    lastLogin: string | null;
    createdAt: string;
    employee: {
        firstName: string;
        lastName: string;
        phone: string | null;
        designation: string;
        salary: string | null;
        joiningDate: string;
        status: string;
        timezone?: string;
        shift?: { name: string; timeZone: string } | null;
        branch?: { id: string; name: string; timezone?: string } | null;
        department: { name: string };
    } | null;
}

interface ProfilePageProps {
    onProfileUpdate?: (newName: string) => void;
}

export default function ProfilePage({ onProfileUpdate }: ProfilePageProps) {
    const deviceTz = getDeviceTimeZone();

    const [profile, setProfile] = useState<ProfileData | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [editing, setEditing] = useState<boolean>(false);
    const [savingProfile, setSavingProfile] = useState<boolean>(false);
    const [submittingPassword, setSubmittingPassword] = useState<boolean>(false);

    const [adminName, setAdminName] = useState<string>("");
    const [firstName, setFirstName] = useState<string>("");
    const [lastName, setLastName] = useState<string>("");
    const [phone, setPhone] = useState<string>("");

    const [tzMode, setTzMode] = useState<DisplayTzMode>("auto");
    const [manualTz, setManualTz] = useState<string>(deviceTz);
    const [savingTz, setSavingTz] = useState<boolean>(false);

    const [currentPassword, setCurrentPassword] = useState<string>("");
    const [newPassword, setNewPassword] = useState<string>("");
    const [confirmPassword, setConfirmPassword] = useState<string>("");

    const syncFormFields = useCallback((data: ProfileData) => {
        setAdminName(data.name || "");
        if (data.employee) {
            setFirstName(data.employee.firstName);
            setLastName(data.employee.lastName);
            setPhone(data.employee.phone || "");
        }
        const prefs = loadDisplayTzPrefs(
            data.employee?.shift?.timeZone ||
                data.employee?.timezone ||
                data.branch?.timezone
        );
        setTzMode(prefs.mode);
        setManualTz(prefs.manualTimeZone);
    }, []);

    const loadProfile = useCallback(async () => {
        try {
            const res = await api.get("/profile");
            const data: ProfileData | null = res.data?.profile ?? res.data?.user ?? null;
            if (data) {
                setProfile(data);
                syncFormFields(data);
                return;
            }
        } catch (error) {
            // Fallback for PlatformAdmin if /profile is not provisioned for platform accounts
            if (axios.isAxiosError(error) && (error.response?.status === 404 || error.response?.status === 403)) {
                try {
                    const verifyRes = await api.get("/auth/verify");
                    const u = verifyRes.data?.user;
                    if (u) {
                        const fallbackProfile: ProfileData = {
                            id: u.id ?? "",
                            name: u.name ?? u.email ?? "Platform Admin",
                            email: u.email ?? "",
                            role: u.role ?? "PlatformAdmin",
                            organizationId: u.organizationId ?? null,
                            branchId: u.branchId ?? null,
                            organization: null,
                            branch: null,
                            lastLogin: null,
                            createdAt: new Date().toISOString(),
                            employee: null,
                        };
                        setProfile(fallbackProfile);
                        syncFormFields(fallbackProfile);
                        return;
                    }
                } catch {
                    // fall through to toast below
                }
            }
            toast.error("Failed to load profile.");
        } finally {
            setLoading(false);
        }
    }, [syncFormFields]);

    useEffect(() => {
        void loadProfile();
    }, [loadProfile]);

    const handleToggleEdit = () => {
        if (!editing && profile) {
            syncFormFields(profile);
        }
        setEditing((prev) => !prev);
    };

    const handleProfileSave = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        try {
            setSavingProfile(true);
            const payload = profile?.employee
                ? {
                      firstName: firstName.trim(),
                      lastName: lastName.trim(),
                      phone: phone.trim() || null,
                  }
                : { name: adminName.trim() };

            const res = await api.put("/profile", payload);
            const updated: ProfileData = res.data.profile;

            setProfile(updated);
            syncFormFields(updated);
            if (onProfileUpdate) {
                onProfileUpdate(updated.name);
            }
            setEditing(false);
            toast.success("Profile updated successfully!");
        } catch (error) {
            if (axios.isAxiosError(error)) {
                toast.error(
                    error.response?.data?.message || "Failed to update profile."
                );
            }
        } finally {
            setSavingProfile(false);
        }
    };

    const handleDisplayTzSave = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        const resolvedTz = tzMode === "auto" ? deviceTz : manualTz;
        if (!isValidTimeZone(resolvedTz)) {
            toast.error("Please select a valid IANA timezone.");
            return;
        }

        try {
            setSavingTz(true);
            localStorage.setItem(
                TZ_STORAGE_KEY,
                JSON.stringify({ mode: tzMode, manualTimeZone: manualTz })
            );
            window.dispatchEvent(new Event("ems-display-tz-updated"));

            await api.patch("/profile/preferences", {
                displayTimezoneMode: tzMode,
                displayTimezone: resolvedTz,
            });

            toast.success(`Display timezone set to ${resolvedTz}.`);
        } catch (error) {
            if (axios.isAxiosError(error)) {
                toast.error(
                    error.response?.data?.message ||
                        "Display timezone saved locally, but server sync failed."
                );
            }
        } finally {
            setSavingTz(false);
        }
    };

    const handlePasswordSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        if (newPassword.length < 6) {
            toast.error("New password must be at least 6 characters long.");
            return;
        }

        if (newPassword !== confirmPassword) {
            toast.error("New passwords do not match.");
            return;
        }

        try {
            setSubmittingPassword(true);
            await api.patch("/profile/password", { currentPassword, newPassword });
            toast.success("Password updated successfully!");
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
        } catch (error) {
            if (axios.isAxiosError(error)) {
                toast.error(
                    error.response?.data?.message || "Failed to update password."
                );
            }
        } finally {
            setSubmittingPassword(false);
        }
    };

    if (loading) {
        return <p className="text-sm text-slate-500">Loading profile...</p>;
    }

    if (!profile) {
        return <p className="text-sm text-red-600">Unable to load profile.</p>;
    }

    const isPlatformAdmin = profile.role === "PlatformAdmin";
    const shiftZone =
        profile.employee?.shift?.timeZone ||
        profile.employee?.timezone ||
        profile.branch?.timezone ||
        "Asia/Kolkata";
    const activeDisplayTz = tzMode === "auto" ? deviceTz : manualTz;
    const branchName = profile.employee?.branch?.name ?? profile.branch?.name ?? null;
    const branchLabel = isPlatformAdmin
        ? "Platform-wide"
        : branchName || (profile.branchId ? "Branch assigned" : "Org-wide");
    const orgName = isPlatformAdmin
        ? "EMS Platform"
        : profile.organization?.name ?? null;

    return (
        <div className="w-full space-y-6">
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
                    <div className="flex items-center gap-4">
                        <div className="w-14 h-14 rounded-full bg-blue-600 text-white flex items-center justify-center text-xl font-bold">
                            {profile.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-slate-900">
                                {profile.name}
                            </h2>
                            <p className="text-sm text-slate-500">
                                {profile.email} •{" "}
                                <span className="font-medium text-slate-700">
                                    {profile.role}
                                </span>
                                {orgName ? ` • ${orgName}` : ""}
                                {!isPlatformAdmin && branchName ? ` (${branchName})` : ""}
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handleToggleEdit}
                        className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
                    >
                        {editing ? "Cancel" : "Edit Profile"}
                    </button>
                </div>

                {editing ? (
                    <form
                        onSubmit={handleProfileSave}
                        className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end"
                    >
                        {profile.employee ? (
                            <>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">
                                        First Name
                                    </label>
                                    <input
                                        required
                                        value={firstName}
                                        onChange={(e) => setFirstName(e.target.value)}
                                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">
                                        Last Name
                                    </label>
                                    <input
                                        required
                                        value={lastName}
                                        onChange={(e) => setLastName(e.target.value)}
                                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">
                                        Phone Number
                                    </label>
                                    <input
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value)}
                                        placeholder="+91 9876543210"
                                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                                    />
                                </div>
                            </>
                        ) : (
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Full Name
                                </label>
                                <input
                                    required
                                    value={adminName}
                                    onChange={(e) => setAdminName(e.target.value)}
                                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                                />
                            </div>
                        )}

                        <div className="md:col-span-3 flex justify-end pt-2">
                            <button
                                type="submit"
                                disabled={savingProfile}
                                className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg transition cursor-pointer"
                            >
                                {savingProfile ? "Saving..." : "Save Changes"}
                            </button>
                        </div>
                    </form>
                ) : profile.employee ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 pt-1 text-sm">
                        <div>
                            <p className="text-xs uppercase text-slate-500">Department</p>
                            <p className="font-medium text-slate-900 mt-1">
                                {profile.employee.department.name}
                            </p>
                        </div>
                        <div>
                            <p className="text-xs uppercase text-slate-500">Designation</p>
                            <p className="font-medium text-slate-900 mt-1">
                                {profile.employee.designation}
                            </p>
                        </div>
                        <div>
                            <p className="text-xs uppercase text-slate-500">Branch</p>
                            <p className="font-medium text-slate-900 mt-1">
                                {branchLabel}
                            </p>
                        </div>
                        <div>
                            <p className="text-xs uppercase text-slate-500">Phone</p>
                            <p className="font-medium text-slate-900 mt-1">
                                {profile.employee.phone || "—"}
                            </p>
                        </div>
                        <div>
                            <p className="text-xs uppercase text-slate-500">Joining Date</p>
                            <p className="font-medium text-slate-900 mt-1 tabular-nums">
                                {formatBusinessDate(profile.employee.joiningDate)}
                            </p>
                        </div>
                        <div>
                            <p className="text-xs uppercase text-slate-500">Status</p>
                            <p className="font-medium text-emerald-600 mt-1">
                                {profile.employee.status}
                            </p>
                        </div>
                        <div className="sm:col-span-2 md:col-span-3">
                            <p className="text-xs uppercase text-slate-500">Assigned Shift TZ</p>
                            <p className="font-medium text-slate-900 mt-1">
                                {profile.employee.shift?.name ?? "Default"} · {shiftZone}
                            </p>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                        <div>
                            <p className="text-xs uppercase text-slate-500">Scope</p>
                            <p className="font-medium text-slate-900 mt-1">
                                {isPlatformAdmin
                                    ? "Platform-wide administrator account."
                                    : `${orgName ?? "Organization"} administrator account · ${branchLabel}.`}
                            </p>
                        </div>
                        {profile.lastLogin && (
                            <div>
                                <p className="text-xs uppercase text-slate-500">Last Login</p>
                                <p className="font-medium text-slate-900 mt-1 tabular-nums">
                                    {formatBusinessDate(profile.lastLogin)}
                                </p>
                            </div>
                        )}
                    </div>
                )}
            </div>

            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div>
                        <h2 className="text-base font-semibold text-slate-900">
                            Display Timezone
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Controls how timestamps are displayed to you. Attendance &amp; shift
                            cutoffs remain governed by {shiftZone}.
                        </p>
                    </div>
                    <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                        Active: {activeDisplayTz}
                    </span>
                </div>

                <form onSubmit={handleDisplayTzSave} className="space-y-4">
                    <div className="flex flex-wrap gap-6 text-sm">
                        <label className="flex items-center gap-2 cursor-pointer">
                            <input
                                type="radio"
                                name="tzMode"
                                checked={tzMode === "auto"}
                                onChange={() => setTzMode("auto")}
                            />
                            <span>Auto-detect from device ({deviceTz})</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                            <input
                                type="radio"
                                name="tzMode"
                                checked={tzMode === "manual"}
                                onChange={() => setTzMode("manual")}
                            />
                            <span>Manual override</span>
                        </label>
                    </div>

                    {tzMode === "manual" && (
                        <div className="max-w-sm flex items-center gap-2">
                            <select
                                value={manualTz}
                                onChange={(e) => setManualTz(e.target.value)}
                                className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                            >
                                {TIMEZONE_OPTIONS.map((tz) => (
                                    <option key={tz.value} value={tz.value}>
                                        {tz.label}
                                    </option>
                                ))}
                            </select>
                            <button
                                type="button"
                                onClick={() => setManualTz(deviceTz)}
                                className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                            >
                                Use Device
                            </button>
                        </div>
                    )}

                    <div className="flex justify-end pt-1">
                        <button
                            type="submit"
                            disabled={savingTz}
                            className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg transition cursor-pointer"
                        >
                            {savingTz ? "Saving..." : "Save Timezone"}
                        </button>
                    </div>
                </form>
            </div>

            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                <h2 className="text-base font-semibold text-slate-900 mb-4">
                    Change Password
                </h2>
                <form
                    onSubmit={handlePasswordSubmit}
                    className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end"
                >
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                            Current Password
                        </label>
                        <input
                            type="password"
                            required
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                            New Password
                        </label>
                        <input
                            type="password"
                            required
                            minLength={6}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                            Confirm New Password
                        </label>
                        <input
                            type="password"
                            required
                            minLength={6}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                    </div>

                    <div className="md:col-span-3 flex justify-end pt-2">
                        <button
                            type="submit"
                            disabled={submittingPassword}
                            className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg transition cursor-pointer"
                        >
                            {submittingPassword ? "Updating..." : "Update Password"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}