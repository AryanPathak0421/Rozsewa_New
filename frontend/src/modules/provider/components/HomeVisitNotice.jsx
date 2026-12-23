import { useEffect, useState } from "react";
import { Home, Loader2 } from "lucide-react";
import API from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/hooks/use-toast";

// Home Visit starts off for every new partner and its switch is in Settings.
// Until it is on, customers can only book "at shop", whatever the service
// says, so a partner selling home services is told here and can turn it on.
const HomeVisitNotice = ({ services }) => {
  const { updateUser } = useAuth();
  const { toast } = useToast();
  const [off, setOff] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    API.get("/provider/profile")
      .then(({ data }) => setOff(data?.isHomeVisitAvailable === false))
      .catch(() => {}); // only a hint: the page works without it
  }, []);

  if (!off || !services.some((s) => (s.serviceType || []).includes("home"))) return null;

  const turnOn = async () => {
    setSaving(true);
    try {
      const { data } = await API.patch("/provider/status", { isHomeVisitAvailable: true });
      updateUser(data);
      setOff(false);
      toast({ title: "Home Visit is on", description: "Customers can now book you at their home." });
    } catch (err) {
      toast({ title: "Could not turn it on", description: err.response?.data?.message || "Check your internet and try again.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section data-home-visit-off className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-left dark:border-amber-500/30 dark:bg-amber-500/10">
      <Home className="h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold text-slate-900 dark:text-white">Home Visit is off</p>
        <p className="mt-0.5 text-[13px] text-slate-600 dark:text-slate-300">Customers can't book you at their home.</p>
      </div>
      <button type="button" onClick={turnOn} disabled={saving}
        className="flex h-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 px-4 text-[13px] font-semibold text-white disabled:opacity-60">
        {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Saving" /> : "Turn on"}
      </button>
    </section>
  );
};

export default HomeVisitNotice;
