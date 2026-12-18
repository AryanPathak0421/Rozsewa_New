import { motion } from "framer-motion";
import { ArrowLeft, ShieldCheck, Zap, TrendingUp, Users, Headphones, Star, Gift, Crown, Info, Loader2, Send, Clock, CheckCircle2, XCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import TopNav from "@/modules/user/components/TopNav";
import BottomNav from "@/modules/user/components/BottomNav";
import API from "@/lib/api";
import { useToast } from "@/components/ui/use-toast";
import PageHeader from "@/modules/user/components/PageHeader";

const CustomerBenefitPolicy = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [policies, setPolicies] = useState([]);
  const [myRequests, setMyRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [requestingId, setRequestingId] = useState(null);

  const icons = { ShieldCheck, Zap, TrendingUp, Users, Headphones, Star, Gift };

  useEffect(() => {
    const load = async () => {
      try {
        const [{ data: publicPolicies }, { data: requests }] = await Promise.all([
          API.get("/public/benefit-policies", { params: { audience: "user" } }),
          API.get("/benefit-requests"),
        ]);
        setPolicies(publicPolicies);
        setMyRequests(requests);
      } catch (err) {
        console.error("Failed to fetch benefit policy data");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const requestStatusFor = (policyId) => {
    const req = myRequests.find(r => r.policyId?._id === policyId);
    return req?.status || null;
  };

  const handleRequest = async (policyId) => {
    setRequestingId(policyId);
    try {
      const { data } = await API.post("/benefit-requests", { policyId });
      setMyRequests(prev => [{ ...data, policyId: { _id: policyId } }, ...prev]);
      toast({ title: "Request submitted", description: "Admin will review your request shortly." });
    } catch (err) {
      toast({ title: "Could not submit request", description: err.response?.data?.message || "Please try again.", variant: "destructive" });
    } finally {
      setRequestingId(null);
    }
  };

  if (loading) return (
    <div className="flex h-screen items-center justify-center bg-white dark:bg-slate-950">
      <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
    </div>
  );

  const benefits = policies.filter(p => p.type === 'benefit');
  const guidelines = policies.filter(p => p.type === 'policy');

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 pb-24 md:pb-0">
      <PageHeader title="Benefit policy" subtitle="Your privileges as a RozSewa customer" back="/profile" />
      <main className="mx-auto max-w-2xl space-y-7 px-4 pb-6 pt-2">

        {/* Intro */}
        <section className="relative overflow-hidden rounded-3xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50 via-teal-50 to-white p-5 dark:border-emerald-500/20 dark:from-emerald-500/15 dark:via-teal-500/10 dark:to-slate-900">
          <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-emerald-300/30 blur-2xl dark:bg-emerald-400/10" />
          <div className="relative flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/30">
              <Crown className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white">Perks made for you</h2>
              <p className="mt-0.5 text-[13.5px] text-slate-600 dark:text-slate-300">Request a benefit below. Our team reviews every request and lets you know.</p>
            </div>
          </div>
        </section>

        {/* Benefits */}
        <section>
          <h3 className="mb-1 text-[17px] font-semibold tracking-tight text-slate-900 dark:text-white">Available benefits</h3>
          {benefits.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {benefits.map((benefit, i) => {
                const Icon = icons[benefit.icon] || ShieldCheck;
                const status = requestStatusFor(benefit._id);
                return (
                  <motion.div
                    key={benefit._id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i, 6) * 0.05 }}
                    className="flex items-start gap-3 py-4"
                  >
                    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${benefit.bgColor || "bg-emerald-50 dark:bg-emerald-500/10"} ${benefit.color || "text-emerald-600"}`}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-[15px] font-semibold text-slate-900 dark:text-white">{benefit.title}</h4>
                      <p className="mt-0.5 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-400">{benefit.description}</p>
                      <div className="mt-2.5">
                        {status === 'pending' && (
                          <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2 py-1 text-[12px] font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"><Clock className="h-3.5 w-3.5" /> Request Pending</span>
                        )}
                        {status === 'approved' && (
                          <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2 py-1 text-[12px] font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" /> Approved</span>
                        )}
                        {status === 'rejected' && (
                          <span className="inline-flex items-center gap-1.5 rounded-md bg-rose-50 px-2 py-1 text-[12px] font-medium text-rose-700 dark:bg-rose-500/10 dark:text-rose-300"><XCircle className="h-3.5 w-3.5" /> Rejected</span>
                        )}
                        {!status && (
                          <button
                            onClick={() => handleRequest(benefit._id)}
                            disabled={requestingId === benefit._id}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
                          >
                            {requestingId === benefit._id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} Request This Benefit
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center rounded-2xl bg-slate-50 px-6 py-10 text-center dark:bg-slate-900">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-sm dark:bg-slate-800">
                <Gift className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="mt-3 text-[14.5px] font-medium text-slate-900 dark:text-white">No active benefits at the moment.</p>
              <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">New perks will show up here as soon as they go live.</p>
            </div>
          )}
        </section>

        {/* Terms Section */}
        {guidelines.length > 0 && (
          <section>
            <h3 className="mb-1 flex items-center gap-2 text-[17px] font-semibold tracking-tight text-slate-900 dark:text-white">
              <Info className="h-4 w-4 text-slate-400" /> Platform Policies
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {guidelines.map((p, i) => (
                <div key={i} className="py-3.5">
                  <h4 className="text-[14.5px] font-medium text-slate-900 dark:text-white">{p.title}</h4>
                  <p className="mt-0.5 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-400">{p.description}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* More perks */}
        <section className="flex items-center gap-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400">
            <Star className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14.5px] font-medium text-slate-900 dark:text-white">Want more perks?</p>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400">Refer friends and earn RozSewa Coins.</p>
          </div>
          <button
            onClick={() => navigate('/refer-earn')}
            className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-[13px] font-medium text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800"
          >
            Refer now
          </button>
        </section>

      </main>
      <BottomNav />
    </div>
  );
};

export default CustomerBenefitPolicy;
