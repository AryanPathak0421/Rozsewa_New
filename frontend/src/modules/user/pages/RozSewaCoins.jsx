import { motion } from "framer-motion";
import { ArrowLeft, Gift } from "lucide-react";
import { useNavigate } from "react-router-dom";
import TopNav from "@/modules/user/components/TopNav";
import BottomNav from "@/modules/user/components/BottomNav";
import CoinWalletPanel from "@/components/CoinWalletPanel";
import PageHeader from "@/modules/user/components/PageHeader";

/** Customer-facing RozSewa Coins wallet. */
const RozSewaCoins = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 pb-24 md:pb-0">
      <PageHeader title="RozSewa Coins" back="/profile"
        right={(
          <motion.button
            whileTap={{ scale: 0.95 }}
            onClick={() => navigate("/refer-earn")}
            className="flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-[13px] font-medium text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800"
          >
            <Gift className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            Earn more
          </motion.button>
        )}
      />
      <main className="mx-auto max-w-2xl px-4 pb-6 pt-2">

        <CoinWalletPanel />
      </main>
      <BottomNav />
    </div>
  );
};

export default RozSewaCoins;
