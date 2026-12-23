import { useCallback, useEffect, useState } from "react";
import { useNavigate, Outlet, useLocation } from "react-router-dom";
import { isStaffRole, staffMayOpen } from "@/lib/staffRoles";
import AdminSidebar, { adminSidebarLinks } from "./AdminSidebar";
import AdminTopNav from "./AdminTopNav";
import AdminMobileNav from "./AdminMobileNav";
import { useAuth } from "@/context/AuthContext";

const AdminLayout = () => {
  const { user, role, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // A page may name itself; one that does not gets its menu name, instead of
  // keeping the name of the page before it.
  const [named, setNamed] = useState({});
  const setTitle = useCallback((title) => setNamed({ path: window.location.pathname, title }), []);
  const title = (named.path === location.pathname && named.title)
    || adminSidebarLinks.find((l) => l.path === location.pathname)?.label || "Admin";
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
    <div className="flex h-screen items-center justify-center bg-white">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-white text-slate-900 light selection:bg-blue-200">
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
