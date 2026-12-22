import ProviderTopNav from "@/modules/provider/components/ProviderTopNav";
import ProviderBottomNav from "@/modules/provider/components/ProviderBottomNav";
import EarningsWidget from "@/modules/provider/components/EarningsWidget";
import { Download, Loader2 } from "lucide-react";
import { useState, useEffect } from "react";
import { useToast } from "@/components/ui/use-toast";
import { Check } from "lucide-react";
import API from "@/lib/api";

const ProviderEarnings = () => {
  const [isExporting, setIsExporting] = useState(false);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    const fetchTransactions = async () => {
      try {
        const { data } = await API.get("/wallet");
        setTransactions(data.transactions);
      } catch (err) {
        toast({ title: "Failed to load transactions", variant: "destructive" });
      } finally {
        setLoading(false);
      }
    };
    fetchTransactions();
  }, []);

  const handleExport = () => {
    setIsExporting(true);
    // Simulate API delay for export generation
    setTimeout(() => {
      setIsExporting(false);
      
      // Create a dummy CSV/JSON blob for download demonstration
      const blob = new Blob([JSON.stringify(transactions, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      
      const a = document.createElement("a");
      a.href = url;
      a.download = `rozsewa-earnings-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast({
        title: "Export Successful",
        description: "Your earnings report has been downloaded.",
      });
    }, 1500);
  };
  return (
    <div className="min-h-screen bg-background pb-24 md:pb-6">
      <ProviderTopNav />
      <main className="mx-auto max-w-6xl px-4 pb-6 pt-3 md:pt-8 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="sr-only">Wallet & Earnings</h1>
            <p className="text-sm text-muted-foreground">Track your revenue and withdraw funds.</p>
          </div>
          <button 
            onClick={handleExport}
            disabled={isExporting}
            className="flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-bold text-foreground shadow-sm hover:bg-muted transition disabled:opacity-70"
          >
            {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} 
            {isExporting ? "Exporting..." : "Export"}
          </button>
        </div>
        
        <EarningsWidget />

        <div className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-sm">
          <h3 className="font-bold tracking-tight text-foreground">Recent Transactions</h3>
          {loading ? (
            <div className="mt-4 flex justify-center p-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
          ) : transactions.length === 0 ? (
            <div className="mt-4 flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
              <p className="text-sm">No transactions to display yet.</p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {transactions.slice(0, 10).map((t, idx) => (
                <div key={t._id || idx} className="flex items-center justify-between p-4 rounded-xl border border-border bg-background shadow-sm">
                  <div>
                    <h4 className="text-sm font-bold text-foreground truncate">{t.title}</h4>
                    <p className="text-xs text-muted-foreground mt-0.5">{new Date(t.createdAt).toLocaleDateString()}</p>
                    <p className="text-[11px] text-muted-foreground font-mono mt-1">Ref: {t._id?.slice(-6).toUpperCase()}</p>
                  </div>
                  <div className="text-right">
                    {/* A debit is money the worker owes, not money they made.
                        Painting every row green showed commission charges as
                        earnings. */}
                    <p className={`text-base font-semibold ${t.type === 'debit' ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {t.type === 'debit' ? '−' : '+'} ₹{t.amount || 0}
                    </p>
                    {t.status === 'pending' ? (
                      <span className="mt-1 inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10.5px] font-bold text-amber-700 border border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/20">Pending</span>
                    ) : t.status === 'failed' ? (
                      <span className="mt-1 inline-flex items-center gap-1 rounded bg-rose-50 px-1.5 py-0.5 text-[10.5px] font-bold text-rose-700 border border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/20">Failed</span>
                    ) : (
                      <span className="mt-1 inline-flex items-center gap-1 rounded bg-blue-50 px-1.5 py-0.5 text-[10.5px] font-bold text-blue-700 border border-blue-100">
                        <Check className="h-2.5 w-2.5" /> Settled
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
      <ProviderBottomNav />
    </div>
  );
};

export default ProviderEarnings;
