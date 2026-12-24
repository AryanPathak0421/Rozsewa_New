import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import API from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useSocket } from "@/context/SocketContext";

const EVERY = 30 * 1000;
// Pages with nothing to approve: they count what is new since last opened.
const SEEN_PAGES = { "/admin/users": "users", "/admin/provider-subscriptions": "subscriptions" };

const readSeen = (key) => {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
};

/** What is waiting in each admin section: { "/admin/bazaar": 3, … } */
export const useSidebarCounts = () => {
  const { user } = useAuth();
  const { socket, unreadSosCount, pendingWithdrawalsCount } = useSocket();
  const { pathname } = useLocation();
  const [counts, setCounts] = useState(null);
  const path = useRef(pathname);
  path.current = pathname;
  const latest = useRef(0);

  const isAdmin = user?.role === "admin" || user?.role === "superadmin";
  const seenKey = `rozsewa_admin_seen_${user?._id}`;

  const refresh = useCallback(async () => {
    if (!isAdmin) return;
    const turn = latest.current += 1;
    try {
      const { data } = await API.get("/admin/sidebar-counts", { params: readSeen(seenKey) });
      // An older answer that comes late must not undo a newer one.
      if (turn !== latest.current || !data?.counts) return;
      const next = { ...data.counts };
      const seen = readSeen(seenKey);
      Object.entries(SEEN_PAGES).forEach(([page, key]) => {
        if (path.current === page) next[page] = 0;
        if (path.current === page || !seen[key]) seen[key] = data.now;
      });
      try { localStorage.setItem(seenKey, JSON.stringify(seen)); } catch { /* storage is full or off */ }
      setCounts(next);
    } catch { /* the numbers already shown stay */ }
  }, [isAdmin, seenKey]);

  // Moving to another page also picks up what was done on the last one.
  useEffect(() => { refresh(); }, [refresh, pathname]);

  useEffect(() => {
    if (!isAdmin) return undefined;
    let soon;
    const refreshSoon = () => { clearTimeout(soon); soon = setTimeout(refresh, 400); };
    const whenVisible = () => { if (!document.hidden) refresh(); };
    const timer = setInterval(whenVisible, EVERY);
    // Approving, rejecting, replying: whatever the admin just saved.
    const watch = API.interceptors.response.use((response) => {
      if (String(response.config?.method).toLowerCase() !== "get") refreshSoon();
      return response;
    });
    window.addEventListener("NEW_NOTIFICATION", refreshSoon);
    document.addEventListener("visibilitychange", whenVisible);
    socket?.on("SUPPORT_TICKET_UPDATED", refreshSoon);
    return () => {
      clearTimeout(soon);
      clearInterval(timer);
      API.interceptors.response.eject(watch);
      window.removeEventListener("NEW_NOTIFICATION", refreshSoon);
      document.removeEventListener("visibilitychange", whenVisible);
      socket?.off("SUPPORT_TICKET_UPDATED", refreshSoon);
    };
  }, [isAdmin, refresh, socket]);

  // Until the server answers, the two numbers the live connection keeps.
  return counts || { "/admin/emergency": unreadSosCount, "/admin/withdrawals": pendingWithdrawalsCount };
};
