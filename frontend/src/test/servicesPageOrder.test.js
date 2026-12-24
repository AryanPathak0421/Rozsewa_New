import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const page = fs.readFileSync(path.resolve("src/modules/provider/pages/ProviderServices.jsx"), "utf8");

describe("partner Services page", () => {
  it("shows Home Visit first, then the partner's own services, then ways to add more", () => {
    const order = ["<HomeVisitNotice services", '{["services", "combos"].map', "groupBySubcategory(shownServices).map", "Catalog for {categoryName}", "<OwnServices "];
    const at = order.map((s) => page.indexOf(s));
    expect(at.every((i) => i > 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });
});
