import ProviderTopNav from "@/modules/provider/components/ProviderTopNav";
import ProviderBottomNav from "@/modules/provider/components/ProviderBottomNav";
import BusinessTiles from "@/modules/provider/components/BusinessTiles";

/** Every part of the partner's business in one place, opened from the bottom bar. */
const ProviderManage = () => (
  <div className="min-h-[100dvh] bg-background pb-20 md:pb-8">
    <ProviderTopNav />
    <main className="mx-auto max-w-6xl px-4 pb-6 pt-3 md:pt-8">
      <BusinessTiles hideTitle />
    </main>
    <ProviderBottomNav />
  </div>
);

export default ProviderManage;
