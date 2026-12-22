import ProviderTopNav from "@/modules/provider/components/ProviderTopNav";
import ProviderBottomNav from "@/modules/provider/components/ProviderBottomNav";
import RecentBookingsList from "@/modules/provider/components/RecentBookingsList";

const ProviderBookings = () => {
  return (
    <div className="min-h-[100dvh] bg-background pb-24 md:pb-6">
      <ProviderTopNav />
      <h1 className="sr-only">Bookings</h1>
      <main className="mx-auto max-w-6xl px-4 pb-6 pt-3 md:pt-8 space-y-6">
        <RecentBookingsList />
      </main>
      <ProviderBottomNav />
    </div>
  );
};

export default ProviderBookings;
