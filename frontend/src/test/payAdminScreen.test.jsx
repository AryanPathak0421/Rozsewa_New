import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { useState } from "react";

vi.mock("@/lib/api", () => ({ default: { get: vi.fn(), post: vi.fn(async () => ({ data: {} })), defaults: { baseURL: "" } } }));
import API from "@/lib/api";
import AuthContext from "@/context/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";

const sewak = { role: "provider", providerCategory: "sewak", kycVerified: true, status: "verified" };
const partner = { role: "provider", providerCategory: "partner", status: "verified" };
const DUES = { debtLimitExceeded: true, currentDebt: 1520.5, allowedLimit: 1500 };

const App = ({ start, at }) => {
  const [user, setUser] = useState(start);
  const value = { user, loading: false, isAuthenticated: true, updateUser: (d) => setUser((u) => ({ ...u, ...d })) };
  return (
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[at]}>
        <ProtectedRoute allowedRoles={["provider", "sewak", "customer"]}><p>the page</p></ProtectedRoute>
      </MemoryRouter>
    </AuthContext.Provider>
  );
};
const open = (user, at = "/provider") => render(<App start={user} at={at} />);

describe("the Pay Admin screen at the dues limit", () => {
  beforeEach(() => API.get.mockReset().mockResolvedValue({ data: {} }));

  it.each([["partner", partner], ["Sewak", sewak]])("is all a %s sees, on any page", (_, who) => {
    for (const at of ["/provider", "/provider/bookings", "/provider/wallet"]) {
      const { unmount } = open({ ...who, ...DUES }, at);
      expect(screen.getByRole("button", { name: /Pay Admin Now/ })).toBeTruthy();
      expect(screen.queryByText("the page")).toBeNull();
      unmount();
    }
  });

  it.each([["partner", partner], ["Sewak", sewak]])("comes up by itself for a %s when a job takes them to the limit, and goes once paid", async (_, who) => {
    open(who);
    expect(screen.getByText("the page")).toBeTruthy();
    API.get.mockResolvedValue({ data: DUES });
    act(() => { window.dispatchEvent(new CustomEvent("WALLET_UPDATED")); });
    await waitFor(() => expect(screen.getByRole("button", { name: /Pay Admin Now/ })).toBeTruthy(), { timeout: 3000 });
    API.get.mockResolvedValue({ data: { debtLimitExceeded: false, currentDebt: 0, allowedLimit: 0 } });
    act(() => { window.dispatchEvent(new CustomEvent("WALLET_UPDATED")); });
    await waitFor(() => expect(screen.getByText("the page")).toBeTruthy(), { timeout: 3000 });
  });

  it("never asks for a customer", async () => {
    open({ role: "customer" }, "/profile");
    act(() => { window.dispatchEvent(new CustomEvent("WALLET_UPDATED")); });
    await new Promise((r) => setTimeout(r, 700));
    expect(API.get).not.toHaveBeenCalled();
  });
});
