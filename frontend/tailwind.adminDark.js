import colors from "tailwindcss/colors.js";

/**
 * Dark mode for the admin panel.
 *
 * Admin pages are written with plain light colours (bg-white, text-slate-900)
 * and no `dark:` twins. Instead of adding one to thousands of classes, each of
 * those colours reads a variable that only `.dark .admin-panel` sets. Anywhere
 * else the variable is missing and the class is exactly Tailwind's own colour,
 * so the customer and partner apps are untouched.
 *
 * Background, text and border are separate, because the same slate-900 is a
 * heading (must turn light) and a dark panel (must stay dark).
 */
const NEUTRALS = ["slate", "gray", "zinc", "neutral", "stone"];
const HUES = ["red", "orange", "amber", "yellow", "lime", "green", "emerald", "teal", "cyan", "sky", "blue", "indigo", "violet", "purple", "fuchsia", "pink", "rose"];

const CARD = [21, 26, 35];
const rgb = (hex) => {
  const h = hex.length === 4 ? hex.replace(/[^#]/g, "$&$&") : hex;
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
};
const mix = (hex, share) => rgb(hex).map((v, i) => Math.round(v * share + CARD[i] * (1 - share)));

const neutral = {
  bg: { 50: [27, 33, 45], 100: [35, 42, 57], 200: [47, 56, 74], 300: [66, 77, 98] },
  text: { 500: [163, 175, 194], 600: [181, 192, 209], 700: [203, 213, 225], 800: [226, 232, 240], 900: [241, 245, 249], 950: [248, 250, 252] },
  border: { 50: [34, 41, 55], 100: [38, 46, 61], 200: [47, 56, 74], 300: [66, 77, 98] },
};
const hue = (c) => ({
  bg: { 50: mix(c[500], 0.13), 100: mix(c[500], 0.22), 200: mix(c[500], 0.34) },
  text: { 600: rgb(c[400]), 700: rgb(c[300]), 800: rgb(c[200]), 900: rgb(c[200]), 950: rgb(c[100]) },
  border: { 50: mix(c[500], 0.2), 100: mix(c[500], 0.28), 200: mix(c[500], 0.38), 300: mix(c[500], 0.52) },
});

const vars = { "--adm-bg-white": CARD.join(" ") };
// bg-white/10 and bg-white/20 are a light veil over a coloured banner, not a card.
const white = ({ opacityValue = 1 }) =>
  Number(opacityValue) < 0.4 ? `rgb(255 255 255 / ${opacityValue})` : `rgb(var(--adm-bg-white, 255 255 255) / ${opacityValue})`;
const themed = { bg: { white }, text: {}, border: {} };

[...NEUTRALS, ...HUES].forEach((name) => {
  const map = NEUTRALS.includes(name) ? neutral : hue(colors[name]);
  Object.entries(map).forEach(([kind, shades]) => {
    themed[kind][name] = {};
    Object.entries(shades).forEach(([shade, value]) => {
      const key = `--adm-${kind}-${name}-${shade}`;
      vars[key] = value.join(" ");
      themed[kind][name][shade] = `rgb(var(${key}, ${rgb(colors[name][shade]).join(" ")}) / <alpha-value>)`;
    });
  });
});

export const adminDarkColors = {
  backgroundColor: themed.bg,
  gradientColorStops: themed.bg,
  textColor: themed.text,
  borderColor: themed.border,
  divideColor: themed.border,
};

export const adminDarkPlugin = ({ addBase }) => addBase({ ".dark .admin-panel, .dark.admin-panel": vars });
