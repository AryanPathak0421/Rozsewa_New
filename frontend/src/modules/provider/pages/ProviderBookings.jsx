import ProviderTopNav from "@/modules/provider/components/ProviderTopNav";
import ProviderBottomNav from "@/modules/provider/components/ProviderBottomNav";
import RecentBookingsList from "@/modules/provider/components/RecentBookingsList";

const ProviderBookings = () => {
  return (
    <div className="min-h-screen bg-background pb-24 md:pb-6">
      <ProviderTopNav />
      <main className="mx-auto max-w-6xl px-4 pb-6 pt-3 md:pt-8 space-y-6">
        <div>
          <h1 className="sr-only">Manage Bookings</h1>
          <p className="text-sm text-muted-foreground">View all your past, present, and pending service requests here.</p>
        </div>
        <RecentBookingsList />
      </main>
      <ProviderBottomNav />
    </div>
  );
};

export default ProviderBookings;
