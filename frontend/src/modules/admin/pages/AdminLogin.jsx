import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Mail, Lock, Loader2, Eye, EyeOff } from "lucide-react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useToast } from "@/components/ui/use-toast";
import { isStaffRole } from "@/lib/staffRoles";
import { useAuth } from "@/context/AuthContext";
import { validateEmail, sanitizeEmail } from "@/lib/emailValidation";

const AdminLogin = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state?.from?.pathname || "/admin") + (location.state?.from?.search || "");
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const { login } = useAuth();


  useEffect(() => {
    // Redirect if already logged in via context
    const auth = JSON.parse(localStorage.getItem("rozsewa_auth_admin"));
    if (auth?.token && isStaffRole(auth?.role)) {
      navigate(from);
    }
  }, [navigate, from]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!email || !password) {
      toast({ title: "Required", description: "Please enter email and password.", variant: "destructive" });
      return;
    }
    if (!validateEmail(email)) {
      toast({ title: "Invalid Email", description: "Please enter a valid email address.", variant: "destructive" });
      return;
    }

    setIsLoading(true);
    try {
      const res = await login(email, password, 'admin');
      if (res.success) {
        if (!isStaffRole(res.data.role)) {
          toast({ title: "Access Denied", description: "This account is not an admin.", variant: "destructive" });
        } else {
          toast({ title: "Welcome back", description: "Successfully logged in to Admin Panel." });
          navigate(from);
        }
      } else {
        toast({ title: "Invalid Credentials", description: res.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Login Error", description: "Server is unreachable.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-gradient-to-b from-blue-50 via-white to-white px-4 py-8">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto flex h-16 w-36 items-center justify-center rounded-2xl border border-slate-200 bg-white p-3">
            <img src="/RozSewa.png" alt="RozSewa" className="h-full w-full object-contain" />
          </div>
          <h2 className="mt-6 text-2xl font-semibold tracking-tight text-slate-900">Admin login</h2>
          <p className="mt-2 text-sm text-slate-500">Sign in to manage RozSewa</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_20px_50px_rgba(0,0,0,0.05)] md:p-8">
          <form onSubmit={handleLogin} className="space-y-5">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-slate-700">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(sanitizeEmail(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all font-medium"
                  placeholder="admin@rozsewa.com"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-slate-700">Password</label>
              </div>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-11 text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all font-medium"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                disabled={isLoading}
                type="submit"
                className="w-full h-12 rounded-full bg-blue-600 text-white font-semibold hover:bg-blue-700 transition-colors disabled:opacity-70 flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    Sign in
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;
