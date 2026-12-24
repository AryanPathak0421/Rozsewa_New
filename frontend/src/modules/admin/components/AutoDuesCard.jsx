import { useEffect, useState } from "react";
import { ArrowRightLeft, Loader2 } from "lucide-react";
import API from "@/lib/api";
import { useToast } from "@/components/ui/use-toast";
import { useConfirm } from "@/hooks/useConfirm";

const rupees = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/**
 * Taking partners' dues out of their withdrawable earnings: on or off, and,
 * while it is off, exactly whose money would move when it is switched on.
 */
const AutoDuesCard = ({ onChanged }) => {
    const { toast } = useToast();
    const confirm = useConfirm();
    const [state, setState] = useState(null);
    const [saving, setSaving] = useState(false);

    const load = () => API.get("/admin/settings/auto-dues").then(({ data }) => setState(data)).catch(() => setState(null));
    useEffect(() => { load(); }, []);

    // Hidden until the server knows about it.
    if (typeof state?.enabled !== "boolean") return null;
    const { enabled, total, partners } = state;

    const change = async () => {
        const ok = await confirm(
            enabled
                ? "New dues will no longer be taken from earnings. Dues already taken stay as they are."
                : partners.length
                    ? `${rupees(total)} will be taken now from the earnings of ${partners.length} partner${partners.length > 1 ? "s" : ""}, and each is told. From then on it happens by itself.`
                    : "No partner has both dues and earnings right now. From now on, dues are taken from earnings by themselves.",
            { title: enabled ? "Stop taking dues from earnings?" : "Take dues from earnings?", confirmLabel: enabled ? "Switch off" : "Switch on" }
        );
        if (!ok) return;
        setSaving(true);
        try {
            const { data } = await API.put("/admin/settings/auto-dues", { enabled: !enabled });
            toast({
                title: data.enabled ? "Dues are now taken from earnings" : "Switched off",
                description: data.enabled ? `${rupees(data.cutTotal)} taken just now.` : "Dues will wait until the partner pays."
            });
            await load();
            onChanged?.();
        } catch (error) {
            toast({ title: "Not saved", description: error.response?.data?.message || "Please try again.", variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="rounded-2xl border border-gray-100 bg-white shadow-sm p-5">
            <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                    <h3 className="font-bold text-gray-900 flex items-center gap-2">
                        <ArrowRightLeft className="h-4 w-4 text-blue-600" /> Take dues from earnings
                    </h3>
                    <p className="mt-1 text-xs text-gray-500">
                        When a partner owes commission, a penalty or a kit instalment, it is taken from their "Available to withdraw" by itself.
                    </p>
                </div>
                <button
                    type="button" role="switch" aria-checked={enabled} aria-label="Take dues from earnings" disabled={saving} onClick={change}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-60 ${enabled ? "bg-emerald-600" : "bg-gray-300"}`}
                >
                    {saving
                        ? <Loader2 className="mx-auto h-4 w-4 animate-spin text-white" />
                        : <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${enabled ? "translate-x-[22px]" : "translate-x-0.5"}`} />}
                </button>
            </div>
            {!enabled && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
                    <p className="text-xs font-bold text-amber-800">
                        {partners.length ? `If you switch it on, ${rupees(total)} is taken now from:` : "No partner has both dues and earnings right now."}
                    </p>
                    {partners.length > 0 && (
                        <ul className="mt-2 max-h-56 space-y-1.5 overflow-y-auto">
                            {partners.map((p, i) => (
                                <li key={`${p.vendorCode}-${i}`} className="flex flex-col text-xs text-amber-900 sm:flex-row sm:justify-between sm:gap-3">
                                    <span className="min-w-0 truncate font-semibold">{p.name}{p.vendorCode && ` · ${p.vendorCode}`}</span>
                                    <span className="shrink-0">Dues {rupees(p.dues)} · Earnings {rupees(p.earnings)} · <b>Takes {rupees(p.cut)}</b></span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </div>
    );
};

export default AutoDuesCard;
