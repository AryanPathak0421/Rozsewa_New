import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route, Outlet } from "react-router-dom";
import API from "@/lib/api";
import PartnerProgramConfig from "@/modules/admin/pages/PartnerProgramConfig";
import { adminSidebarLinks } from "@/modules/admin/components/AdminSidebar";

vi.mock("@/lib/api", () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));

const old = {
  _id: "p1", name: "Old plan", price: 499, planType: "monthly", duration: 30, providerCategory: "sewak",
  commissionRate: 5, settlementType: "24_hours", displayOrder: 3, features: ["Dedicated RM"], status: "active", isActive: false,
};

const open = async () => {
  render(
    <MemoryRouter initialEntries={["/admin/partner-program?tab=subscriptions"]}>
      <Routes>
        <Route element={<Outlet context={{ setTitle: () => {} }} />}>
          <Route path="/admin/partner-program" element={<PartnerProgramConfig />} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
  await screen.findByText("Old plan");
};
const set = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("subscription plans in Partner Program", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    API.get.mockImplementation(async (url) => ({ data: url === "/admin/subscriptions" ? [old] : url === "/admin/partner-program-config" ? {} : [] }));
    API.post.mockResolvedValue({ data: {} });
    API.put.mockResolvedValue({ data: {} });
  });

  it("is the only place in the menu for plans", () => {
    expect(adminSidebarLinks.some((l) => l.path === "/admin/subscriptions")).toBe(false);
    expect(adminSidebarLinks.some((l) => l.path === "/admin/partner-program")).toBe(true);
  });

  it("saves the billing cycle, role, settlement, order and own benefits of a new plan", async () => {
    await open();
    fireEvent.click(screen.getByText("Add Plan"));
    set("Plan Name", "Gold");
    set("Price (₹)", "299");
    set("Commission Rate (%)", "7");
    set("Billing Cycle", "monthly");
    set("Target Provider Role", "sewak");
    set("Settlement Type", "24_hours");
    set("Display Order", "2");
    set("Other Benefits (comma separated)", "Dedicated RM, , 24/7 Support");
    fireEvent.click(screen.getByText("Create Plan"));
    await waitFor(() => expect(API.post).toHaveBeenCalled());
    expect(API.post.mock.calls[0][1]).toMatchObject({
      name: "Gold", price: 299, commissionRate: 7, planType: "monthly", duration: 30, providerCategory: "sewak",
      settlementType: "24_hours", displayOrder: 2, features: ["Dedicated RM", "24/7 Support"], isActive: true,
    });
  });

  it("keeps everything of a plan that is opened and saved, a switched-off one too", async () => {
    await open();
    expect(screen.getByText("Inactive")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Edit Old plan"));
    fireEvent.click(screen.getAllByText("Save Changes").at(-1));
    await waitFor(() => expect(API.put).toHaveBeenCalled());
    const { _id, status, ...kept } = old;
    expect(API.put.mock.calls[0]).toEqual(["/admin/subscriptions/p1", expect.objectContaining({ ...kept, status: "inactive" })]);
  });
});
