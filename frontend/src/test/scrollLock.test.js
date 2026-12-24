import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(path.join(dir, f.name)) : [path.join(dir, f.name)]));

describe("the page behind a popup stays still", () => {
  // Popups lock the page through body's overflow. The window only obeys it
  // while html's own overflow is left alone.
  it("html sets no overflow of its own", () => {
    const css = fs.readFileSync(path.resolve("src/index.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel, body]) => /(^|[\s,])html\s*(,|$)/.test(sel.trim()) && /overflow/.test(body));
    expect(rules.map((r) => r[0].trim())).toEqual([]);
  });

  it("every full-screen popup of the partner and customer apps locks the page", () => {
    // Not popups: a login page's backdrop, a whole-screen page and a loader.
    const notPopups = ["CustomerLogin.jsx", "LocationGate.jsx", "ProtectedRoute.jsx", "MyServiceCards.jsx"]; // the last is locked by ProviderServices
    const missing = ["modules/provider", "modules/user", "components"].flatMap((d) => files(path.resolve("src", d)))
      .filter((f) => f.endsWith(".jsx") && !f.includes(`${path.sep}ui${path.sep}`) && !notPopups.includes(path.basename(f)))
      .filter((f) => { const s = fs.readFileSync(f, "utf8"); return s.includes("fixed inset-0") && !/useScrollLock\(|body\.style\.overflow = ['"]hidden/.test(s); })
      .map((f) => path.basename(f));
    expect(missing).toEqual([]);
  });
});
