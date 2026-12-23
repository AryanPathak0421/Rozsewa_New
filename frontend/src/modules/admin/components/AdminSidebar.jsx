import { Link, useLocation, useNavigate } from "react-router-dom";
import React, { useState } from 'react';
import { useAuth } from "@/context/AuthContext";
import PinModal from "./PinModal";
import { useSocket } from "@/context/SocketContext";
import {
  LayoutDashboard, Users, UserCheck, CalendarDays, IndianRupee, Tag,
  MessageSquare, Briefcase, Settings, Image, ShieldCheck, CreditCard,
  Percent, Landmark, Map, Zap, Wallet, BarChart4, ShieldAlert, TrendingUp,
  Gift, HelpCircle, Megaphone, Terminal, ShieldAlert as SuperShield, Lock, LogOut, UserPlus, History, Moon, MapPin, Recycle, FileText, Coins,
  GraduationCap, Building2, UserCog, Package, Layers, ShoppingCart, ClipboardCheck, Send, LayoutGrid, Sparkles, MessageSquareHeart, Search
} from "lucide-react";

export const adminSidebarLinks = [
  { path: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { path: "/admin/bazaar", label: "Bazaar Ads", icon: Recycle },
  { path: "/admin/broadcast", label: "Broadcast", icon: Send },
  { path: "/admin/users", label: "Users", icon: Users },
  { path: "/admin/supervisors", label: "Supervisors", icon: ShieldCheck },
  { path: "/admin/employees", label: "Employees", icon: Users },
  { path: "/admin/providers", label: "Providers", icon: UserCheck },
  { path: "/admin/subscriptions", label: "Subscription Plans", icon: CreditCard },
  { path: "/admin/provider-subscriptions", label: "Provider & Sewak Subscriptions", icon: ShieldCheck },
  { path: "/admin/sewaks", label: "Sewak Management", icon: Users },
  { path: "/admin/sewak-enquiries", label: "Sewak Enquiries", icon: MessageSquare },
  { path: "/admin/verify-sewaks", label: "Verify Sewaks", icon: UserPlus },
  { path: "/admin/verify-employees", label: "Verify Employees", icon: UserPlus },
  { path: "/admin/verify-combos", label: "Verify Combos", icon: UserPlus },
  { path: "/admin/sewak-pricing", label: "Sewak Pricing Management", icon: IndianRupee },
  // { path: "/admin/kyc", label: "KYC Verification", icon: ShieldCheck },
  { path: "/admin/bookings", label: "Bookings", icon: CalendarDays },
  { path: "/admin/leads", label: "Leads Management", icon: Briefcase },
  { path: "/admin/dispatch", label: "Job Dispatching", icon: Zap },
  { path: "/admin/emergency", label: "24x7 Emergency", icon: ShieldAlert },
  { path: "/admin/99cards", label: "Registration / 99 Cards", icon: CreditCard },
  { path: "/admin/commission", label: "Settlements", icon: Landmark },
  // { path: "/admin/finance", label: "Finance & GST", icon: Wallet },
  { path: "/admin/earnings", label: "Earnings", icon: IndianRupee },
  { path: "/admin/withdrawals", label: "Withdrawal Requests", icon: Landmark },

  { path: "/admin/coupons", label: "Coupons", icon: Tag },
  { path: "/admin/coins", label: "RozSewa Coins", icon: Coins },
  { path: "/admin/offer-management", label: "Offer Management", icon: Gift },
  { path: "/admin/insta-work", label: "Insta Work", icon: Zap },
  { path: "/admin/provider-reports", label: "Provider Reports", icon: ShieldAlert },
  { path: "/admin/reports", label: "User Reports", icon: MessageSquare },
  { path: "/admin/zones", label: "Zones & Cities", icon: Map },

  { path: "/admin/feedback", label: "Feedback", icon: MessageSquare },
  { path: "/admin/user-feedback", label: "User Feedback", icon: MessageSquareHeart },
  { path: "/admin/support", label: "Support Tickets", icon: HelpCircle },
  { path: "/admin/services", label: "Services Catalog", icon: Briefcase },
  { path: "/admin/service-requests", label: "Partner Services", icon: Briefcase },
  { path: "/admin/skill-sessions", label: "Skill Sessions", icon: GraduationCap },
  { path: "/admin/training-centers", label: "Training Centers", icon: Building2 },
  { path: "/admin/trainers", label: "Trainers", icon: UserCog },
  { path: "/admin/training-records", label: "Training Records", icon: ClipboardCheck },
  { path: "/admin/starter-kits", label: "Starter Kits", icon: Package },
  { path: "/admin/kit-combos", label: "Combo Packs", icon: Layers },
  { path: "/admin/kit-orders", label: "Kit Orders & Inventory", icon: ShoppingCart },
  { path: "/admin/kit-payment-settings", label: "Kit Payment Settings", icon: Coins },
  { path: "/admin/benefit-policies", label: "Benefit Policies", icon: ShieldCheck },
  { path: "/admin/banners", label: "App Banners", icon: Image },
  { path: "/admin/spotlight", label: "Spotlight", icon: Sparkles },
  { path: "/admin/home-tiles", label: "Home Tiles Media", icon: LayoutGrid },
  { path: "/admin/provider-banners", label: "Provider Banners", icon: Megaphone },
  { path: "/admin/help-training", label: "Help & Training", icon: HelpCircle },
  { path: "/admin/activity-log", label: "System Logs", icon: Terminal },
  { path: "/admin/commission-analytics", label: "Commission Analytics", icon: TrendingUp },
  { path: "/admin/partner-program", label: "Partner Program", icon: ShieldCheck },
  { path: "/admin/settings", label: "Global Settings", icon: Settings },
  { path: "/admin/fee-settings", label: "Fee Settings", icon: Coins },
  { path: "/admin/settings/cash-limits", label: "Cash Limits", icon: CreditCard },
  { path: "/admin/distance-charges", label: "Distance Charges", icon: MapPin },
  { path: "/admin/settings/service-radius", label: "Service Radius", icon: MapPin },
];

// The menu in sections. A link missing here still shows, under "More".
const MENU_GROUPS = [
  ["Overview", ["/admin", "/admin/broadcast", "/admin/bazaar", "/admin/activity-log"]],
  ["Bookings & jobs", ["/admin/bookings", "/admin/dispatch", "/admin/emergency", "/admin/leads", "/admin/insta-work"]],
  ["Customers & support", ["/admin/users", "/admin/user-feedback", "/admin/feedback", "/admin/support", "/admin/reports", "/admin/provider-reports"]],
  ["Partners", ["/admin/providers", "/admin/service-requests", "/admin/subscriptions", "/admin/provider-subscriptions", "/admin/partner-program", "/admin/benefit-policies", "/admin/99cards"]],
  ["Sewaks", ["/admin/sewaks", "/admin/verify-sewaks", "/admin/sewak-enquiries", "/admin/sewak-pricing"]],
  ["Team", ["/admin/supervisors", "/admin/employees", "/admin/verify-employees"]],
  ["Money", ["/admin/earnings", "/admin/commission", "/admin/commission-analytics", "/admin/withdrawals", "/admin/fee-settings", "/admin/settings/cash-limits", "/admin/distance-charges"]],
  ["Offers & coins", ["/admin/coupons", "/admin/offer-management", "/admin/coins"]],
  ["Catalog & app", ["/admin/services", "/admin/banners", "/admin/spotlight", "/admin/home-tiles", "/admin/provider-banners"]],
  ["Training & kits", ["/admin/skill-sessions", "/admin/training-centers", "/admin/trainers", "/admin/training-records", "/admin/help-training", "/admin/starter-kits", "/admin/kit-combos", "/admin/kit-orders", "/admin/kit-payment-settings", "/admin/verify-combos"]],
  ["Settings", ["/admin/settings", "/admin/zones", "/admin/settings/service-radius"]],
];

const menuItem = (active) =>
  `flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] transition-colors ${active ? "bg-blue-50 font-semibold text-blue-700" : "text-slate-700 hover:bg-slate-50"}`;

const AdminSidebar = ({ isOpen, setIsOpen }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { unreadSosCount, pendingWithdrawalsCount } = useSocket();
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Filter links based on admin permissions
  const filteredLinks = adminSidebarLinks.filter(link => {
    if (user?.role === 'superadmin') return true;
    if (user?.role === 'admin') {
      if (!user.permissions || user.permissions.length === 0) return true;
      return user.permissions.includes(link.path);
    }
    if (user?.role === 'supervisor') {
      if (link.path === "/admin/sewaks") {
        return user?.allowedCreationScope === 'all';
      }
      return link.path === "/admin/employees" || link.path === "/admin";
    }
    if (user?.role === 'employee') {
      return link.path === "/admin";
    }
    return false;
  }).filter(link => link.label.toLowerCase().includes(searchQuery.toLowerCase()));

  const grouped = new Set(MENU_GROUPS.flatMap(([, paths]) => paths));
  const sections = [
    ...MENU_GROUPS.map(([name, paths]) => [name, paths.map(p => filteredLinks.find(l => l.path === p)).filter(Boolean)]),
    ["More", filteredLinks.filter(l => !grouped.has(l.path))],
  ].filter(([, links]) => links.length > 0);

  const handleSuperAdminClick = (e) => {
    e.preventDefault();
    setIsPinModalOpen(true);
  };

    return (
      <>
        {/* Mobile Overlay */}
        {isOpen && (
          <div 
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
            onClick={() => setIsOpen(false)}
          />
        )}
        
        {/* Sidebar */}
        <aside className={`fixed inset-y-0 left-0 z-50 flex h-screen w-[270px] shrink-0 flex-col border-r border-slate-200 bg-white transition-transform duration-300 ease-in-out md:sticky md:top-0 md:translate-x-0 ${isOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"}`}>
      <Link to="/admin" onClick={() => setIsOpen(false)} className="flex h-16 shrink-0 items-center gap-3 px-5">
        <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-white p-1 ring-1 ring-slate-200">
          <img src="/assets/logo-mark.png" alt="" className="h-full w-full object-contain" />
        </span>
        <span>
          <span className="block text-[17px] font-semibold leading-tight tracking-tight text-slate-900">RozSewa</span>
          <span className="block text-[12.5px] leading-tight text-slate-500">Admin panel</span>
        </span>
      </Link>

      <div className="px-4 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search menu"
            aria-label="Search menu"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:bg-white"
          />
        </div>
      </div>

      <nav className="custom-scrollbar flex-1 overflow-y-auto px-3 pb-4">
        {sections.map(([name, links]) => (
          <div key={name} className="pt-3">
            <p className="px-3 pb-1 text-[12px] font-medium text-slate-400">{name}</p>
            {links.map((link) => {
              const isActive = location.pathname === link.path;
              const label = (link.path === "/admin/employees" && user?.role === 'supervisor') ? "My Team" : link.label;
              return (
                <Link key={link.path} to={link.path} onClick={() => setIsOpen(false)} className={menuItem(isActive)}>
                  <link.icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? "text-blue-600" : "text-slate-400"}`} strokeWidth={1.75} />
                  <span className="flex-1">{label}</span>
                  {link.path === "/admin/emergency" && unreadSosCount > 0 && (
                    <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] text-white">
                      {unreadSosCount > 9 ? '9+' : unreadSosCount}
                    </span>
                  )}
                  {link.path === "/admin/withdrawals" && pendingWithdrawalsCount > 0 && (
                    <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-amber-500 px-1.5 text-[11px] text-white">
                      {pendingWithdrawalsCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
        {sections.length === 0 && <p className="px-3 py-6 text-center text-sm text-slate-500">No menu item found</p>}

        {user?.role === 'superadmin' && (
          <div className="mt-3 border-t border-slate-200 pt-3">
            <p className="px-3 pb-1 text-[12px] font-medium text-slate-400">Super admin only</p>
            <button onClick={handleSuperAdminClick} className={`${menuItem(location.pathname === "/admin/super")} w-full text-left`}>
              <SuperShield className="h-[18px] w-[18px] shrink-0 text-amber-500" strokeWidth={1.75} />
              <span className="flex-1">Super Admin</span>
              <Lock className="h-3.5 w-3.5 text-slate-400" />
            </button>
            {[
              { path: "/admin/audit-logs", label: "Audit Logs", icon: History },
              { path: "/admin/sewak-incentives", label: "Sewak Incentives", icon: Zap },
              { path: "/admin/night-charge", label: "Night Charges", icon: Moon },
            ].map((link) => (
              <Link key={link.path} to={link.path} onClick={() => setIsOpen(false)} className={menuItem(location.pathname === link.path)}>
                <link.icon className={`h-[18px] w-[18px] shrink-0 ${location.pathname === link.path ? "text-blue-600" : "text-slate-400"}`} strokeWidth={1.75} />
                <span className="flex-1">{link.label}</span>
              </Link>
            ))}
          </div>
        )}
      </nav>

      <div className="mt-auto border-t border-slate-200 px-5 py-3">
        <div className="flex items-center gap-3">
          <div className={`flex h-9 w-9 items-center justify-center rounded-full font-bold text-sm overflow-hidden shrink-0 ${user?.role === 'superadmin' ? 'bg-amber-100 text-amber-700' : 'bg-blue-600 text-white'
            }`}>
            {user?.avatar || user?.profileImage ? (
              <img
                src={user.avatar || user.profileImage}
                alt="Profile"
                className="h-full w-full object-cover"
                onError={(e) => {
                  e.target.style.display = 'none';
                  e.target.nextSibling.style.display = 'flex';
                }}
              />
            ) : null}
            <span
              className="h-full w-full items-center justify-center font-bold text-sm"
              style={{ display: user?.avatar || user?.profileImage ? 'none' : 'flex' }}
            >
              {user?.name?.charAt(0) || 'AD'}
            </span>
          </div>
          <div>
            <p className="truncate text-[14px] font-semibold text-slate-900">{user?.name || 'Admin'}</p>
            <p className="text-[12.5px] text-slate-500">
              {user?.role === 'superadmin' ? 'Super Administrator' : 
               user?.role === 'supervisor' ? 'Supervisor' : 
               user?.role === 'employee' ? 'Employee' : 'Administrator'}
            </p>
          </div>
          <button
            onClick={async () => {
              if (window.confirm("Are you sure you want to logout?")) {
                await logout();
                window.location.replace("/admin/login");
              }
            }}
            className="ml-auto rounded-full p-2 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
            title="Logout"
            aria-label="Logout"
          >
            <LogOut className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>

      <PinModal
        isOpen={isPinModalOpen}
        onClose={() => setIsPinModalOpen(false)}
        onSuccess={() => navigate("/admin/super")}
      />
    </aside>
    </>
  );
};

export default AdminSidebar;
