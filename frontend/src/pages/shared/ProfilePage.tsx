import { useEffect, useState, type SubmitEvent } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import api from "../../api/axios";

interface ProfileData {
    id: string;
    name: string;
    email: string;
    role: string;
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
        department: { name: string };
    } | null;
}

interface ProfilePageProps {
    onProfileUpdate?: (newName: string) => void;
}

export default function ProfilePage({ onProfileUpdate }: ProfilePageProps) {
    const [profile, setProfile] = useState<ProfileData | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [editing, setEditing] = useState<boolean>(false);
    const [savingProfile, setSavingProfile] = useState<boolean>(false);
    const [submittingPassword, setSubmittingPassword] = useState<boolean>(false);

    const [adminName, setAdminName] = useState<string>("");
    const [firstName, setFirstName] = useState<string>("");
    const [lastName, setLastName] = useState<string>("");
    const [phone, setPhone] = useState<string>("");

    const [currentPassword, setCurrentPassword] = useState<string>("");
    const [newPassword, setNewPassword] = useState<string>("");
    const [confirmPassword, setConfirmPassword] = useState<string>("");

    const syncFormFields = (data: ProfileData) => {
        setAdminName(data.name);
        if (data.employee) {
            setFirstName(data.employee.firstName);
            setLastName(data.employee.lastName);
            setPhone(data.employee.phone || "");
        }
    };

    const loadProfile = async () => {
        try {
            const res = await api.get("/profile");
            const data: ProfileData = res.data.profile;
            setProfile(data);
            syncFormFields(data);
        } catch {
            toast.error("Failed to load profile.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadProfile();
    }, []);

    const handleToggleEdit = () => {
        if (!editing && profile) {
            syncFormFields(profile);
        }
        setEditing((prev) => !prev);
    };

    const handleProfileSave = async (e: SubmitEvent<HTMLFormElement>) => {
        e.preventDefault();

        try {
            setSavingProfile(true);
            const payload = profile?.employee
                ? { firstName, lastName, phone }
                : { name: adminName };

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

    const handlePasswordSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
        e.preventDefault();

        if (newPassword.length < 6) {
            return toast.error("New password must be at least 6 characters long.");
        }

        if (newPassword !== confirmPassword) {
            return toast.error("New passwords do not match.");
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
                            <p className="text-xs uppercase text-slate-500">Phone</p>
                            <p className="font-medium text-slate-900 mt-1">
                                {profile.employee.phone || "—"}
                            </p>
                        </div>
                        <div>
                            <p className="text-xs uppercase text-slate-500">Joining Date</p>
                            <p className="font-medium text-slate-900 mt-1 tabular-nums">
                                {new Date(profile.employee.joiningDate).toLocaleDateString()}
                            </p>
                        </div>
                        <div>
                            <p className="text-xs uppercase text-slate-500">Status</p>
                            <p className="font-medium text-emerald-600 mt-1">
                                {profile.employee.status}
                            </p>
                        </div>
                    </div>
                ) : (
                    <p className="text-sm text-slate-500">
                        System administrator account.
                    </p>
                )}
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