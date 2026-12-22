// Under a partner's PAN, Aadhaar or GST number: whether the verification
// service really confirmed it, or an admin has to compare it with the photo.
// `kycChecks` comes from the server; a number with no record counts as not checked.
const KycCheckNote = ({ provider, kind, className = "" }) => {
  const checked = provider?.kycChecks?.[kind];
  if (checked === undefined) return null;
  return checked
    ? <span className={`block text-[11px] font-semibold text-emerald-700 ${className}`}>Checked online</span>
    : <span className={`block text-[11px] font-semibold text-amber-700 ${className}`}>Not checked online, compare with photo</span>;
};

export default KycCheckNote;
