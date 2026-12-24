import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, act, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdminSidebar from "@/modules/admin/components/AdminSidebar";

const { api, server, me } = vi.hoisted(() => {
  const server = { counts: {}, now: "2026-12-24T10:00:00.000Z", fail: false, answered: null };
  return { server, me: { user: { _id: "a1", role: "superadmin", name: "Admin" } }, api: {
    get: vi.fn(async () => { if (server.fail) throw new Error("404"); return { data: { counts: server.counts, now: server.now } }; }),
    interceptors: { response: { use: vi.fn((ok) => { server.answered = ok; return 1; }), eject: vi.fn() } },
  } };
});
vi.mock("@/lib/api", () => ({ default: api }));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => me }));
vi.mock("@/context/SocketContext", () => ({ useSocket: () => ({ socket: null, unreadSosCount: 2, pendingWithdrawalsCount: 3 }) }));

const open = (at = "/admin") => render(<MemoryRouter initialEntries={[at]}><AdminSidebar isOpen setIsOpen={() => {}} /></MemoryRouter>);
const item = (name) => screen.getByText(name).closest("a");
const last = () => api.get.mock.calls.at(-1);

describe("counts in the admin menu", () => {
  beforeEach(() => {
    vi.clearAllMocks(); localStorage.clear();
    Object.assign(server, { counts: {}, fail: false }); me.user = { _id: "a1", role: "superadmin", name: "Admin" };
  });
  afterEach(cleanup);

  it("shows each section its own number, and nothing for 0", async () => {
    server.counts = { "/admin/bazaar": 4, "/admin/support": 120, "/admin/leads": 0 };
    open();
    await waitFor(() => expect(item("Bazaar Ads")).toHaveTextContent("Bazaar Ads4"));
    expect(item("Support Tickets")).toHaveTextContent("99+");
    expect(item("Leads Management").textContent).toBe("Leads Management");
    expect(screen.getByLabelText("4 waiting")).toBeInTheDocument();
  });

  it("refreshes on a live notification, and after the admin changes something", async () => {
    open();
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
    server.counts = { "/admin/withdrawals": 1 };
    act(() => { window.dispatchEvent(new CustomEvent("NEW_NOTIFICATION")); });
    await waitFor(() => expect(item("Withdrawal Requests")).toHaveTextContent("Withdrawal Requests1"));
    server.counts = { "/admin/withdrawals": 0 };
    act(() => { server.answered({ config: { method: "get" } }); });
    act(() => { server.answered({ config: { method: "put" } }); });
    await waitFor(() => expect(item("Withdrawal Requests").textContent).toBe("Withdrawal Requests"));
    expect(api.get).toHaveBeenCalledTimes(3);
  });

  it("Users counts from the last time the page was opened, and clears on opening it", async () => {
    open();
    await waitFor(() => expect(localStorage.getItem("rozsewa_admin_seen_a1")).toContain(server.now));
    cleanup();
    server.counts = { "/admin/users": 5 };
    open();
    await waitFor(() => expect(item("Users")).toHaveTextContent("Users5"));
    expect(last()[1].params.users).toBe("2026-12-24T10:00:00.000Z");
    server.now = "2026-12-24T11:00:00.000Z";
    fireEvent.click(item("Users"));
    await waitFor(() => expect(item("Users").textContent).toBe("Users"));
    await waitFor(() => expect(JSON.parse(localStorage.getItem("rozsewa_admin_seen_a1")).users).toBe(server.now));
  });

  it("keeps the old SOS and withdrawal numbers when the server has no counts", async () => {
    server.fail = true;
    open();
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(item("24x7 Emergency")).toHaveTextContent("24x7 Emergency2");
    expect(item("Withdrawal Requests")).toHaveTextContent("Withdrawal Requests3");
  });

  it("does not ask for a supervisor, who may not see them", async () => {
    me.user = { _id: "s1", role: "supervisor", name: "S" };
    open();
    await act(async () => {});
    expect(api.get).not.toHaveBeenCalled();
  });
});
