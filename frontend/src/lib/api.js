import axios from "axios";
import { proveMobile } from "@/lib/mobileOtp";
import { startWait, waitForRequest } from "@/lib/screenWait";

const API = axios.create({
    baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
    headers: {},
});

// Payments and bookings hold the screen while they are sent. Ended before the
// other answers are handled: one of those may ask for an OTP.
API.interceptors.request.use((config) => {
    const wait = waitForRequest(config);
    config.endWait = wait ? startWait(wait) : null;
    return config;
});
API.interceptors.response.use(
    (response) => { response.config?.endWait?.(); return response; },
    (error) => { error?.config?.endWait?.(); return Promise.reject(error); }
);

// Add a request interceptor to attach JWT token
API.interceptors.request.use(
    (config) => {
        // A photo that gets no answer must end in "try again", not wait for ever.
        // The server itself gives up on the photo host after a minute.
        if (config.url === "/upload" && !config.timeout) config.timeout = 75000;
        // Determine storage key based on current path to avoid session conflicts, with fallbacks for cross-panel access
        let storageKey = "rozsewa_auth";
        const path = window.location.pathname;
        if (path.startsWith("/provider")) {
            storageKey = "rozsewa_auth_provider";
        } else if (path.startsWith("/admin")) {
            storageKey = "rozsewa_auth_admin";
        } else if (path.startsWith("/trainer")) {
            storageKey = "rozsewa_auth_trainer";
        } else {
            // On customer-facing routes, check customer session first, then fall back to provider or admin session
            const hasCustomerToken = JSON.parse(localStorage.getItem("rozsewa_auth") || "null")?.token;
            if (!hasCustomerToken) {
                if (JSON.parse(localStorage.getItem("rozsewa_auth_provider") || "null")?.token) {
                    storageKey = "rozsewa_auth_provider";
                } else if (JSON.parse(localStorage.getItem("rozsewa_auth_admin") || "null")?.token) {
                    storageKey = "rozsewa_auth_admin";
                }
            }
        }

        const authData = JSON.parse(localStorage.getItem(storageKey));
        if (authData?.token) {
            config.headers.Authorization = `Bearer ${authData.token}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

const SESSION_KEYS = ["rozsewa_auth", "rozsewa_auth_admin", "rozsewa_auth_provider", "rozsewa_auth_user", "rozsewa_auth_trainer"];

/**
 * Forgets only the login the server turned down. The customer, partner and
 * admin logins in one browser are separate; one ending used to end them all.
 */
const endSessionOf = (config) => {
    const token = String(config?.headers?.Authorization || "").replace(/^Bearer /, "");
    if (!token) return;
    for (const key of SESSION_KEYS) {
        try {
            if (JSON.parse(localStorage.getItem(key) || "null")?.token === token) localStorage.removeItem(key);
        } catch {
            localStorage.removeItem(key); // unreadable, so of no use to anyone
        }
    }
};

// Add a response interceptor to handle token expiration/401 unauthorized errors globally
API.interceptors.response.use(
    (response) => response,
    async (error) => {
        // The number in this request has to be proved first: ask for the OTP,
        // then send the same request again.
        const sentAs = error.config;
        if (error.response?.status === 403 && error.response.data?.code === "MOBILE_NOT_VERIFIED" && !sentAs?.askedForOtp) {
            let mobile;
            try { mobile = JSON.parse(sentAs.data).mobile; } catch { /* not a form with a number */ }
            if (await proveMobile(mobile)) return API({ ...sentAs, askedForOtp: true });
        }
        if (error.response && error.response.status === 401) {
            const path = window.location.pathname;
            // Prevent redirect loop if already on login pages
            if (!path.includes("/login")) {
                endSessionOf(error.config);

                let redirectPath = "/login";
                if (path.startsWith("/admin")) {
                    redirectPath = "/admin/login";
                } else if (path.startsWith("/provider")) {
                    redirectPath = "/provider/login";
                } else if (path.startsWith("/trainer")) {
                    redirectPath = "/trainer/login";
                }

                // Force browser redirect to login
                window.location.replace(redirectPath);
            }
        }
        return Promise.reject(error);
    }
);

export default API;
