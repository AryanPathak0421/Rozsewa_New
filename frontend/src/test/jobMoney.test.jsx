import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { jobMoney } from "@/lib/jobMoney";
import IncomingRequestModal from "@/modules/provider/components/IncomingRequestModal";

vi.mock("@/lib/api", () => ({ default: { patch: vi.fn() } }));
vi.mock("@/context/SocketContext", () => ({ useSocket: () => ({ socket: null, stopAlarmSound: () => {} }) }));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: { _id: "p" } }) }));

describe("what a job is worth to the partner", () => {
  it("counts what the customer's wallet and RozSewa already paid", () => {
    expect(jobMoney({ totalAmount: 0, walletPaid: 1 })).toMatchObject({ value: 1, left: 0, fromWallet: 1, prepaid: 1 });
    expect(jobMoney({ amount: 700, walletPaid: 200, coinDiscount: 50, offerSubsidy: 50 })).toMatchObject({ value: 1000, left: 700, byRozSewa: 100, prepaid: 300 });
    expect(jobMoney({ totalAmount: 500 })).toMatchObject({ value: 500, left: 500, prepaid: 0 });
  });
});

describe("the new request popup", () => {
  const show = (r) => { render(<IncomingRequestModal request={{ bookingId: "b", serviceName: "Pipe", serviceLocation: "shop", ...r }} onAction={() => {}} />); };
  const total = () => document.querySelector("[data-job-value]").textContent;
  const pay = () => document.querySelector("[data-job-payment]").textContent;

  it("shows the full value of a job already paid from the wallet, not zero", () => {
    show({ amount: 0, walletPaid: 499, paymentMode: "now" });
    expect(total()).toBe("₹499");
    expect(pay()).toMatch(/Already paid/);
    expect(screen.queryByText(/Wait for Online Pay/)).toBeNull();
    expect(screen.queryByText("₹0")).toBeNull();
  });
  it("says how much is left to collect when the wallet covered a part", () => {
    show({ amount: 1050, walletPaid: 200, travelAmount: 50, paymentMode: "after" });
    expect(total()).toBe("₹1,250");
    expect(pay()).toMatch(/Collect ₹1,050 after the job/);
    expect(screen.getByText("₹1,200")).toBeTruthy(); // base price
  });
  it("takes a coupon off, but not coins, which RozSewa pays", () => {
    show({ amount: 800, discountAmount: 200, coinDiscount: 100, paymentMode: "after" });
    expect(total()).toBe("₹900");
    expect(screen.getByText("₹1,000")).toBeTruthy();
    expect(screen.getByText("- ₹100")).toBeTruthy();
  });
});
