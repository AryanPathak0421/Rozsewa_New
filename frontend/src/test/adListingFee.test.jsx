import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AddScrap from "@/modules/user/pages/Scrap/AddScrap";
import { waitForRequest } from "@/lib/screenWait";

const { toast, api, server } = vi.hoisted(() => {
  const server = { fee: 0 };
  return { toast: vi.fn(), server, api: {
    get: vi.fn(async (url) => ({ data: { success: true, data: url.includes("settings") ? { listingFee: server.fee } : [{ name: "Cars", subCategories: [] }] } })),
    post: vi.fn(async (url) => ({ data: url === "/payment/order" ? { id: "o1", amount: 1000, currency: "INR", key: "k" } : { success: true } })),
  } };
});
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: { _id: "me" } }) }));
vi.mock("@/lib/api", () => ({ default: api }));

const type = (hint, value) => fireEvent.change(screen.getByPlaceholderText(hint), { target: { value } });
const open = async () => {
  localStorage.setItem("rozsewa_ad_photos_me", JSON.stringify({ at: Date.now(), urls: ["https://x/1.jpg", "https://x/2.jpg"] }));
  const { container } = render(<MemoryRouter><AddScrap /></MemoryRouter>);
  await screen.findByRole("button", { name: "Category: Cars" });
  type("Brand, model, key details", "A good car");
  type(/Include condition/, "Runs well and is kept clean.");
  type("0", "1000");
  type("e.g. 42 MG Road, near Apollo", "42 MG Road");
  type("e.g. MG Road", "MG Road"); type("e.g. Mumbai", "Indore"); type("e.g. MH", "MP");
  return () => fireEvent.submit(container.querySelector("form"));
};
const posted = (url) => api.post.mock.calls.filter(([u]) => u === url);

describe("the fee for posting an ad", () => {
  let opened;
  beforeEach(() => {
    vi.clearAllMocks(); localStorage.clear(); window.scrollTo = () => {}; opened = 0;
    window.Razorpay = function () { return { on() {}, open() { opened += 1; } }; };
  });
  afterEach(() => { cleanup(); delete window.Razorpay; });

  it("0 means free: the ad is posted with no payment", async () => {
    server.fee = 0;
    const submit = await open();
    expect(await screen.findByRole("button", { name: "Post Ad" })).toBeTruthy();
    expect(screen.queryByText(/listing fee applies/)).toBeNull();
    submit();
    await waitFor(() => expect(posted("/bazaar/post")).toHaveLength(1));
    expect(posted("/payment/order")).toHaveLength(0);
    expect(opened).toBe(0);
    expect(posted("/bazaar/post")[0][1].images).toHaveLength(2);
  });

  it("any other fee is paid first", async () => {
    server.fee = 10;
    const submit = await open();
    await screen.findByRole("button", { name: "Pay ₹10 & Post Ad" });
    submit();
    await waitFor(() => expect(opened).toBe(1));
    expect(posted("/bazaar/post")).toHaveLength(0);
  });

  it("a fee changed since the page opened is shown before anything is charged", async () => {
    server.fee = 0;
    const submit = await open();
    await screen.findByRole("button", { name: "Post Ad" });
    server.fee = 25;
    submit();
    await screen.findByRole("button", { name: "Pay ₹25 & Post Ad" });
    expect(api.post).not.toHaveBeenCalled();
    expect(JSON.stringify(toast.mock.calls)).toMatch(/₹25/);
  });

  it("the loader names what is really happening", () => {
    const title = (url) => waitForRequest({ method: "post", url }).title;
    expect(title("/bazaar/post")).toBe("Posting your ad");
    expect(title("/bazaar/unlock")).toBe("Unlocking the contact");
  });
});
