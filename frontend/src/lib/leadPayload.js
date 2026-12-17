// Builds the request body sent to POST /leads and the draft endpoints from the
// lead form's state. Kept as a pure function so the payload contract can be
// tested without rendering the whole form.
export function buildLeadPayload(s = {}) {
  return {
    categoryId: s.categoryId,
    subcategoryId: s.subcategoryId || null,
    serviceId: s.serviceId || null,
    subServiceId: s.serviceId || null,
    formId: s.formId,
    formVersion: s.formVersion,
    requirementTitle: s.requirementTitle,
    requirementDesc: s.requirementDesc,
    dynamicAnswers: s.dynamicAnswers || [],
    // The contact the customer entered (may differ from their account).
    contactName: s.contactName || "",
    contactPhone: s.contactPhone || "",
    contactEmail: s.contactEmail || "",
    preferredDate: s.preferredDate,
    preferredTime: s.preferredTime,
    isDateFlexible: s.isDateFlexible,
    isTimeFlexible: s.isTimeFlexible,
    location: s.coordinates ? { type: 'Point', coordinates: s.coordinates } : undefined,
    locationDetail: s.locationDetail,
    attachments: [],
    draftId: s.mode === 'submit' ? s.draftId : undefined,
  };
}
