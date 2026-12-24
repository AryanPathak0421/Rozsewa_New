import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { compressImage } from "@/lib/imageCompression";
import API from "@/lib/api";

// Photos were stuck on "uploading" for ever in the phone app: whatever the
// phone does with the picture, this must always answer with a file to send.
describe("making a photo smaller always ends", () => {
  const photo = new File(["original"], "me.jpg", { type: "image/jpeg" });
  let drawing, decode;
  const RealImage = window.Image;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    URL.createObjectURL = () => "blob:x"; URL.revokeObjectURL = () => {};
    decode = (img) => img.onload?.();
    window.Image = class { constructor() { this.width = 4000; this.height = 3000; } set src(_) { queueMicrotask(() => decode(this)); } };
    drawing = { drawImage: () => {}, toBlob: (cb) => cb(new Blob(["s"], { type: "image/jpeg" })) };
    HTMLCanvasElement.prototype.getContext = () => drawing;
    HTMLCanvasElement.prototype.toBlob = (cb) => drawing.toBlob(cb);
  });
  afterEach(() => { vi.useRealTimers(); window.Image = RealImage; });

  const answer = async () => {
    let got; compressImage(photo, 800, 800).then((f) => { got = f; });
    for (let i = 0; i < 40 && !got; i += 1) { await new Promise((r) => setImmediate(r)); await vi.advanceTimersByTimeAsync(1000); }
    return got;
  };

  it("gives the smaller photo when all is well", async () => { const f = await answer(); expect(f).not.toBe(photo); expect(f.type).toBe("image/jpeg"); });
  it("gives the original when the phone cannot draw it", async () => { drawing.drawImage = () => { throw new Error("no memory"); }; expect(await answer()).toBe(photo); });
  it("gives the original when the phone never finishes the smaller one", async () => { drawing.toBlob = () => {}; expect(await answer()).toBe(photo); });
  it("gives the original when the picture never opens", async () => { decode = () => {}; expect(await answer()).toBe(photo); });
});

it("only a photo upload has a time limit", async () => {
  const limit = async (url) => (await API.post(url, {}, { adapter: async (config) => ({ data: config.timeout, config, headers: {}, status: 200 }) })).data;
  expect(await limit("/upload")).toBe(75000);
  expect(await limit("/bookings")).toBeFalsy();
});
