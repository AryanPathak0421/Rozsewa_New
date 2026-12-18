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
            className="flex items-center gap-1.5 rounded-xl bg-primary/10 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-primary"
          >
            <Gift className="h-4 w-4" />
            Earn more
          </motion.button>
        )}
      />
      <main className="container max-w-2xl space-y-6 px-4 py-6">

        <CoinWalletPanel />
      </main>
      <BottomNav />
    </div>
  );
};

export default RozSewaCoins;
