import { TrendingUp, CalendarDays, BarChart3 } from "lucide-react";
import { useState, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import API from "@/lib/api";

const EarningsWidget = () => {
  const [stats, setStats] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user, isAuthenticated } = useAuth();

  const fetchStats = async () => {
    if (!isAuthenticated || !user) return;
    try {
      const { data } = await API.get("/provider/stats");
      setStats([
        { title: "Today", amount: `₹${Number(data.today || 0).toLocaleString("en-IN")}`, icon: TrendingUp, color: "text-emerald-600 dark:text-emerald-400" },
        { title: "This week", amount: `₹${Number(data.week || 0).toLocaleString("en-IN")}`, icon: CalendarDays, color: "text-blue-600 dark:text-blue-400" },
        { title: "This month", amount: `₹${Number(data.month || 0).toLocaleString("en-IN")}`, icon: BarChart3, color: "text-purple-600 dark:text-purple-400" },
      ]);
    } catch (err) {
      console.error("Failed to fetch stats", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchStats();
    } else {
      setLoading(false);
    }
  }, [isAuthenticated, user]);

  if (loading) return <div className="h-24 animate-pulse rounded-2xl bg-muted"></div>;

  return (
    <div>
      <div className="grid grid-cols-3 divide-x divide-slate-100 rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {stats.map((stat) => (
          <div key={stat.title} className="min-w-0 px-2 py-4 text-center">
            <stat.icon className={`mx-auto h-[18px] w-[18px] ${stat.color}`} />
            <p className="mt-1.5 truncate text-[17px] font-semibold tabular-nums text-slate-900 dark:text-white">{stat.amount}</p>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400">{stat.title}</p>
          </div>
        ))}
      </div>
      {/* What the partner earned — not the customers' total bill. */}
      <p className="mt-2 text-center text-[12px] text-slate-500 dark:text-slate-400">After commission, incl. tips</p>
    </div>
  );
};

export default EarningsWidget;
