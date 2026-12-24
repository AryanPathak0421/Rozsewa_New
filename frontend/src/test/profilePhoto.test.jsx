import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("@/lib/api", () => ({ default: { post: vi.fn(), put: vi.fn() } }));
vi.mock("@/lib/imageCompression", () => ({ compressImage: async (f) => f }));
vi.mock("@/components/LivePhotoCapture", () => ({
  default: ({ open, onCapture }) => (open ? <button onClick={() => onCapture(new File(["c"], "cam.jpg", { type: "image/jpeg" }))}>shutter</button> : null),
}));

import API from "@/lib/api";
import ProfilePhoto from "@/modules/user/components/ProfilePhoto";

const pick = (file = new File(["x"], "me.png", { type: "image/png" })) =>
  fireEvent.change(document.querySelector("input[type=file]"), { target: { files: [file] } });

describe("the customer's profile photo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    API.post.mockResolvedValue({ data: { url: "https://x/new.jpg" } });
    API.put.mockResolvedValue({ data: {} });
  });

  it("is saved as soon as it is picked, without Save changes", async () => {
    const onSaved = vi.fn();
    render(<ProfilePhoto avatar={null} onSaved={onSaved} />);
    pick();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("https://x/new.jpg"));
    expect(API.put).toHaveBeenCalledWith("/auth/profile", { avatar: "https://x/new.jpg" });
    expect(screen.getByText(/photo saved/i)).toBeTruthy();
  });

  it("can be taken with the camera, for phones whose gallery does not open", async () => {
    const onSaved = vi.fn();
    render(<ProfilePhoto avatar={null} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole("button", { name: /camera/i }));
    fireEvent.click(screen.getByText("shutter"));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it("says what went wrong and keeps the old photo", async () => {
    API.post.mockRejectedValue({ response: { data: { message: "File too big" } } });
    const onSaved = vi.fn();
    render(<ProfilePhoto avatar="https://x/old.jpg" onSaved={onSaved} />);
    pick();
    expect(await screen.findByText(/File too big/)).toBeTruthy();
    expect(onSaved).not.toHaveBeenCalled();
    expect(document.querySelector("img").getAttribute("src")).toBe("https://x/old.jpg");
  });

  it("refuses a file that is not a photo, and shows an iPhone photo as JPG", async () => {
    const onSaved = vi.fn();
    render(<ProfilePhoto avatar={null} onSaved={onSaved} />);
    pick(new File(["x"], "a.pdf", { type: "application/pdf" }));
    expect(await screen.findByText(/choose a photo/i)).toBeTruthy();
    expect(API.post).not.toHaveBeenCalled();
    API.post.mockResolvedValue({ data: { url: "https://x/me.heic" } });
    pick();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("https://x/me.jpg"));
  });

  it("shows the plain icon when the saved photo no longer opens", () => {
    render(<ProfilePhoto avatar="https://x/gone.jpg" onSaved={() => {}} />);
    fireEvent.error(document.querySelector("img"));
    expect(document.querySelector("img")).toBeNull();
  });
});
