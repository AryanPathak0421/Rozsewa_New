import { CheckCircle, Clock } from "lucide-react";

/**
 * Beside a number on the registration forms. `true`: the service confirmed it.
 * "manual": the service could not be reached, so RozSewa checks it by hand.
 */
const KycBadge = ({ state }) => {
  if (state === true) return <span className="flex items-center gap-1 text-[12px] font-semibold text-emerald-600"><CheckCircle className="h-3.5 w-3.5" /> Verified</span>;
  if (state === "manual") return <span className="flex items-center gap-1 text-[12px] font-semibold text-amber-700"><Clock className="h-3.5 w-3.5" /> We will check this</span>;
  return null;
};

export default KycBadge;
