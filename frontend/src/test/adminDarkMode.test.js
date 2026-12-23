import { describe, it, expect } from "vitest";
import colors from "tailwindcss/colors";
import { adminDarkColors, adminDarkPlugin } from "../../tailwind.adminDark.js";

const lum = (c) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
let dark;
adminDarkPlugin({ addBase: (css) => { dark = Object.values(css)[0]; } });
const rgb = (key) => dark[key].split(" ").map(Number);

describe("admin dark mode", () => {
  it("leaves the customer and partner apps on Tailwind's own colours", () => {
    expect(adminDarkColors.textColor.blue[600]).toBe("rgb(var(--adm-text-blue-600, 37 99 235) / <alpha-value>)");
    expect(colors.blue[600]).toBe("#2563eb");
    expect(adminDarkColors.backgroundColor.white({})).toContain("255 255 255");
  });

  it("keeps every darkened text readable on a card and on its own tint", () => {
    const card = rgb("--adm-bg-white");
    Object.keys(dark).filter((k) => k.startsWith("--adm-text-")).forEach((k) => {
      const [, name] = k.match(/--adm-text-([a-z]+)-/);
      expect(contrast(rgb(k), card), k).toBeGreaterThan(4.5);
      expect(contrast(rgb(k), rgb(`--adm-bg-${name}-100`)), `${k} on ${name}-100`).toBeGreaterThan(4.5);
    });
  });
});
