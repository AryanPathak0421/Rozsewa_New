import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { useState } from "react";

vi.mock("@/lib/api", () => ({ default: { post: vi.fn() } }));
vi.mock("@/lib/imageCompression", () => ({ compressImage: vi.fn(async (f) => new File(["small"], f.name, { type: "image/jpeg" })) }));
vi.mock("@/components/LivePhotoCapture", () => ({
  default: ({ open, onCapture }) => (open ? <button type="button" onClick={() => onCapture(new File(["c"], "cam.jpg", { type: "image/jpeg" }))}>shutter</button> : null),
}));
URL.createObjectURL = () => "blob:preview";
URL.revokeObjectURL = () => {};

import API from "@/lib/api";
import { compressImage } from "@/lib/imageCompression";
import AdPhotos, { photosProblem } from "@/modules/user/components/AdPhotos";

let photos;
const Form = () => { const [p, set] = useState([]); photos = p; return <AdPhotos photos={p} setPhotos={set} />; };
const img = (name, type = "image/jpeg") => new File(["x"], name, { type });
const pick = (...files) => fireEvent.change(document.querySelector("input[type=file]"), { target: { files } });
const urls = () => photos.map((p) => p.url);

describe("the photos of a Bazaar ad", () => {
  let n;
  beforeEach(() => { vi.clearAllMocks(); n = 0; API.post.mockImplementation(async () => ({ data: { url: `https://x/${(n += 1)}.jpg` } })); });

  it("are made smaller and uploaded as soon as they are chosen", async () => {
    render(<Form />);
    pick(img("a.jpg"), img("b.jpg"));
    await waitFor(() => expect(urls()).toEqual(["https://x/1.jpg", "https://x/2.jpg"]));
    expect(compressImage).toHaveBeenCalledTimes(2);
    expect(photosProblem(photos)).toBe("");
  });

  it("can be taken with the camera", async () => {
    render(<Form />);
    fireEvent.click(screen.getByRole("button", { name: /camera/i }));
    fireEvent.click(screen.getByText("shutter"));
    await waitFor(() => expect(urls()).toEqual(["https://x/1.jpg"]));
    expect(photosProblem(photos)).toMatch(/at least 2/);
  });

  it("say why one failed, hold back the payment, and can be tried again", async () => {
    render(<Form />);
    API.post.mockRejectedValueOnce({ response: { data: { message: "File size too large" } } });
    pick(img("a.jpg"), img("b.jpg"), img("c.jpg"));
    expect(await screen.findByText(/File size too large/)).toBeTruthy();
    await waitFor(() => expect(photos.filter((p) => p.url)).toHaveLength(2));
    expect(photosProblem(photos)).toMatch(/not uploaded/);
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    await waitFor(() => expect(photosProblem(photos)).toBe(""));
  });

  it("hold back the payment while still uploading", () => {
    expect(photosProblem([{ url: "a" }, { url: "b" }, { busy: true }])).toMatch(/still uploading/);
  });

  it("keep the first ten and refuse what is not a photo", async () => {
    render(<Form />);
    pick(img("a.pdf", "application/pdf"), ...Array.from({ length: 12 }, (_, i) => img(`${i}.jpg`)));
    await waitFor(() => expect(photos.filter((p) => p.url)).toHaveLength(10));
    expect(photos).toHaveLength(10);
  });
});
