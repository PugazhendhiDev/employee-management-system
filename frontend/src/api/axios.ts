import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:4000",
  withCredentials: true,
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const message = String(error?.response?.data?.message || "").toLowerCase();

    if (
      (status === 401 || status === 403) &&
      (message.includes("suspended") || message.includes("deactivated"))
    ) {
      const target = "/login?reason=suspended";
      if (window.location.pathname !== "/login") {
        window.location.replace(target);
      }
    }

    return Promise.reject(error);
  }
);

export default api;