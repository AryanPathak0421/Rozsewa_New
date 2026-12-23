/** What a business told us at registration (step 5), for the admin reviewing it. */
const BusinessDetails = ({ provider }) => {
  const d = provider?.businessDetails;
  if (provider?.accountType !== "business" || !d?.designation) return null;
  const rows = [
    ["Staff", d.staffCount ?? "N/A"],
    ["Registered by", d.designation],
    ["Udyam number", d.udyam || "Not given"],
  ];
  return (
    <div className="space-y-3" data-business-details>
      <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-400">Business Details</h4>
      <div className="flex gap-4 rounded-xl border border-gray-200 bg-white p-4">
        {d.shopPhoto && (
          <a href={d.shopPhoto} target="_blank" rel="noreferrer" className="h-24 w-32 shrink-0 overflow-hidden rounded-lg bg-gray-100">
            <img src={d.shopPhoto} alt="Shop" className="h-full w-full object-cover" />
          </a>
        )}
        <dl className="min-w-0 flex-1 space-y-2">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="shrink-0 text-xs text-gray-500">{label}</dt>
              <dd className="truncate text-xs font-bold text-gray-900">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
};

export default BusinessDetails;
