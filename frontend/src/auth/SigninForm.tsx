import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import api from "../api/axios";
import { ToastContainer, toast } from "react-toastify";
import type { AuthUser } from "../types/auth";

interface SigninFormData {
  email: string;
  password: string;
}

interface SigninFormProps {
  onAuthSuccess?: (user: AuthUser) => void;
}

export default function SigninForm({ onAuthSuccess }: SigninFormProps) {
  const [formData, setFormData] = useState<SigninFormData>({
    email: "",
    password: "",
  });
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    if (searchParams.get("reason") === "suspended") {
      toast.error("Your account or organization is suspended or deactivated.");
    }
  }, [searchParams]);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const email = formData.email.trim();
    const { password } = formData;

    if (!email || !password) {
      toast.error("All fields are required.");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      toast.error("Please enter a valid email address.");
      return;
    }

    try {
      setIsSubmitting(true);

      const response = await api.post(
        "/auth/signin",
        { email, password },
        { withCredentials: true }
      );

      const rawUser = response.data?.user;
      if (rawUser) {
        const normalizedUser: AuthUser = {
          userId: rawUser.userId ?? rawUser.id,
          name: rawUser.name,
          email: rawUser.email,
          role: rawUser.role,
          organizationId: rawUser.organizationId ?? null,
          branchId: rawUser.branchId ?? null,
          isActive: rawUser.isActive,
        };

        if (onAuthSuccess) {
          onAuthSuccess(normalizedUser);
        }

        const destination =
          normalizedUser.role === "PlatformAdmin"
            ? "/platform/organizations"
            : "/";
        navigate(destination, { replace: true });
        return;
      }

      navigate("/", { replace: true });
    } catch (error) {
      if (axios.isAxiosError(error)) {
        toast.error(
          error.response?.data?.message || "Invalid email or password."
        );
      } else {
        toast.error("An unexpected error occurred.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full min-h-screen flex justify-center items-center bg-slate-100 px-4">
      <ToastContainer />
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm bg-white p-8 rounded-2xl shadow-md border border-slate-200 space-y-5"
      >
        <div className="text-center space-y-1">
          <h1 className="text-2xl font-bold text-slate-900">Welcome back!</h1>
        </div>
        <div className="flex flex-col space-y-1.5">
          <label htmlFor="email" className="text-sm font-medium text-slate-700">
            Email Address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            value={formData.email}
            onChange={handleChange}
            placeholder="you@example.com"
            className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
          />
        </div>

        <div className="flex flex-col space-y-1.5">
          <label
            htmlFor="password"
            className="text-sm font-medium text-slate-700"
          >
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={6}
            value={formData.password}
            onChange={handleChange}
            placeholder="••••••••"
            className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:bg-blue-400 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition cursor-pointer disabled:cursor-not-allowed"
        >
          {isSubmitting ? "Logging in..." : "Log in"}
        </button>
      </form>
    </div>
  );
}