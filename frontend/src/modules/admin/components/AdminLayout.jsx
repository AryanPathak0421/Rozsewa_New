import { useEffect, useState } from "react";
import { useNavigate, Outlet, useLocation } from "react-router-dom";
import { isStaffRole, staffMayOpen } from "@/lib/staffRoles";
import AdminSidebar from "./AdminSidebar";
import AdminTopNav from "./AdminTopNav";
import AdminMobileNav from "./AdminMobileNav";
import { useAuth } from "@/context/AuthContext";

const AdminLayout = () => {
  const { user, role, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [title, setTitle] = useState("Dashboard");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    
    if (!loading) {
      if (!user || !isStaffRole(role)) {
        navigate("/admin/login", { state: { from: location } });
        return;
      }
      if (!staffMayOpen(user, location.pathname)) {
        navigate("/admin");
        return;
      }
    }

    // Permission check for regular admins
    // None saved means all, as in the menu and on the server.
    if (!loading && role === 'admin' && user.permissions?.length && location.pathname !== '/admin') {
      const currentPath = location.pathname;
      const isAllowed = user.permissions.some(p => currentPath === p || currentPath.startsWith(`${p}/`));
      if (!isAllowed) {
        navigate("/admin"); // Redirect to dashboard
      }
    }

    // Force light mode for admin module
    document.documentElement.classList.remove("dark");
  }, [navigate, user, role, loading, location.pathname]);

  if (loading) return (
    <div className="flex h-screen items-center justify-center bg-gray-50">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#f1f7fe] text-gray-900 font-sans light selection:bg-blue-200">
      <AdminSidebar isOpen={isMobileMenuOpen} setIsOpen={setIsMobileMenuOpen} />
      <div className="flex flex-1 flex-col overflow-hidden">
        <AdminTopNav title={title} toggleMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)} />
        <main className="flex-1 overflow-y-auto p-4 md:p-8 pb-24 md:pb-8">
          <Outlet context={{ setTitle }} />
        </main>
        <AdminMobileNav />
      </div>
    </div>
  );
};

export default AdminLayout;
