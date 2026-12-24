import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import CustomerLogin from "@/modules/user/pages/CustomerLogin";

const { api, signup, answer } = vi.hoisted(() => {
  const answer = {};
  const refuse = (status, message) => Promise.reject({ response: { status, data: { message } } });
  return { answer, signup: vi.fn(), api: { defaults: { baseURL: "/api" }, get: vi.fn(async () => ({ data: {} })), put: vi.fn(), post: vi.fn((url) => {
    if (answer[url]) return refuse(...answer[url]);
    return Promise.resolve({ data: url === "/auth/check-existence" ? { exists: false } : { success: true } });
  }) } };
});
vi.mock("@/lib/api", () => ({ default: api }));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ signup, detectLocation: async () => null, isAuthenticated: false }) }));

const type = (hint, value) => fireEvent.change(screen.getByPlaceholderText(hint), { target: { value } });
const calls = (url) => api.post.mock.calls.filter(([u]) => u === url).length;
const press = (name) => fireEvent.submit(screen.getByRole("button", { name }).closest("form"));
const toOtp = async () => {
  render(<MemoryRouter initialEntries={["/login?ref=AB12"]}><CustomerLogin /></MemoryRouter>);
  type("Enter your name", "Asha Rao"); type("you@example.com", "a@b.com"); type("10-digit number", "9876543210");
  type("Create password", "secret1"); type("Building, Area, Landmark...", "42 MG Road Indore");
  press("Send OTP");
  await screen.findByPlaceholderText("••••••");
};

describe("the OTP on customer sign up", () => {
  beforeEach(() => { vi.clearAllMocks(); sessionStorage.clear(); localStorage.clear(); Object.keys(answer).forEach((k) => delete answer[k]); signup.mockResolvedValue({ success: true }); });
  afterEach(cleanup);

  it("says how long the code works, beside the 30 seconds for Resend", async () => {
    await toOtp();
    expect(screen.getByText("Code works for 5 minutes")).toBeInTheDocument();
    expect(screen.getByText("Resend in 30s")).toBeInTheDocument();
  });

  it("a code that was right is not asked for again when the account could not be made", async () => {
    signup.mockResolvedValueOnce({ success: false, error: "Email is already registered" });
    await toOtp();
    type("••••••", "123456");
    press("Complete Registration");
    await screen.findByText("Email is already registered");
    type("you@example.com", "c@d.com");
    answer["/auth/verify-otp"] = [400, "Invalid or expired OTP"]; // used up
    press("Complete Registration");
    await waitFor(() => expect(signup).toHaveBeenCalledTimes(2));
    expect(calls("/auth/verify-otp")).toBe(1);
    expect(screen.queryByText("Invalid or expired OTP")).toBeNull();
  });

  it("another number needs its own code", async () => {
    await toOtp();
    type("10-digit number", "9876543211");
    expect(screen.queryByPlaceholderText("••••••")).toBeNull();
    press("Send OTP");
    await screen.findByPlaceholderText("••••••");
    expect(calls("/auth/send-otp")).toBe(2);
  });

  it("shows the server's own reason, not always 'expired'", async () => {
    await toOtp();
    answer["/auth/verify-otp"] = [429, "Too many wrong attempts. Please try again after some time."];
    type("••••••", "111111");
    press("Complete Registration");
    await screen.findByText(/Too many wrong attempts/);
  });
});
