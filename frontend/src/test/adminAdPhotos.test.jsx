import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, Outlet } from "react-router-dom";
import AdminBazaar from "@/modules/admin/pages/AdminBazaar";

const { api } = vi.hoisted(() => {
  const images = [1, 2, 3, 4, 5, 6].map((n) => `https://x/${n}.jpg`);
  const ad = { _id: "ad1", title: "Good car", description: "d", category: "Cars", condition: "Good", price: 100, images, status: "pending_review", sellerId: { name: "S" } };
  return { api: { get: vi.fn(async () => ({ data: { success: true, data: [ad], total: 1 }, headers: {} })), put: vi.fn() } };
});
vi.mock("@/lib/api", () => ({ default: api }));

const viewer = () => screen.queryByRole("dialog", { name: "Photo" });
const shown = () => within(viewer()).getByRole("img").getAttribute("src");
const review = async () => {
  render(<MemoryRouter><Routes><Route element={<Outlet context={{ setTitle() {} }} />}><Route path="/" element={<AdminBazaar />} /></Route></Routes></MemoryRouter>);
  fireEvent.click(await screen.findByRole("button", { name: /^review/i }));
  return within(screen.getByText("Review Ad").closest(".fixed"));
};

describe("ad photos in admin", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it("Review Ad shows every photo, and a click opens it large", async () => {
    const popup = await review();
    const photos = popup.getAllByRole("button", { name: /^Open photo/ });
    expect(photos).toHaveLength(6);
    expect(viewer()).toBeNull();
    fireEvent.click(photos[1]);
    expect(shown()).toBe("https://x/2.jpg");
    expect(viewer()).toHaveTextContent("2 / 6");
  });

  it("moves between photos, and closing leaves Review Ad open", async () => {
    const popup = await review();
    fireEvent.click(popup.getByRole("button", { name: "Open photo 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Next photo" }));
    expect(shown()).toBe("https://x/2.jpg");
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(shown()).toBe("https://x/6.jpg");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(viewer()).toBeNull();
    expect(screen.getByText("Review Ad")).toBeInTheDocument();
    fireEvent.click(popup.getByRole("button", { name: "Open photo 3" }));
    fireEvent.click(screen.getByRole("button", { name: "Close photo" }));
    expect(viewer()).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("photos on the waiting list open too", async () => {
    await review();
    fireEvent.click(screen.getAllByRole("button", { name: "Open photo 4" })[0]);
    expect(shown()).toBe("https://x/4.jpg");
  });
});
