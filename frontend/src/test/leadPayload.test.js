import { describe, it, expect } from "vitest";
import { buildLeadPayload } from "@/lib/leadPayload";

describe("buildLeadPayload", () => {
  it("sends the contact details the customer entered", () => {
    // These are collected and validated on the form; if the payload drops them,
    // the server falls back to the account's number and partners call the wrong
    // person after unlocking the lead.
    const p = buildLeadPayload({
      mode: "submit", categoryId: "c1",
      contactName: "Asha", contactPhone: "9876543210", contactEmail: "asha@t.co",
    });
    expect(p.contactName).toBe("Asha");
    expect(p.contactPhone).toBe("9876543210");
    expect(p.contactEmail).toBe("asha@t.co");
  });

  it("keeps the existing payload fields", () => {
    const p = buildLeadPayload({
      mode: "submit", categoryId: "c1", serviceId: "s1",
      coordinates: [75.8, 22.7], draftId: "d1",
      dynamicAnswers: [{ fieldKey: "x", value: "y" }],
    });
    expect(p).toMatchObject({ categoryId: "c1", serviceId: "s1", subServiceId: "s1", draftId: "d1" });
    expect(p.location).toEqual({ type: "Point", coordinates: [75.8, 22.7] });
    expect(p.dynamicAnswers).toEqual([{ fieldKey: "x", value: "y" }]);
  });

  it("omits draftId unless submitting", () => {
    expect(buildLeadPayload({ mode: "draft", draftId: "d1" }).draftId).toBeUndefined();
  });
});
