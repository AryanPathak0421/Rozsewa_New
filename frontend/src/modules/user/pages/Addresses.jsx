import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, MapPin, Plus, Home, Briefcase, Navigation, Trash2, X, Map, Edit2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import TopNav from "@/modules/user/components/TopNav";
import BottomNav from "@/modules/user/components/BottomNav";
import { useToast } from "@/components/ui/use-toast";
import API from "@/lib/api";
import PageHeader from "@/modules/user/components/PageHeader";
import { useConfirm } from "@/hooks/useConfirm";
import { useScrollLock } from "@/lib/scrollLock";

const Addresses = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const confirm = useConfirm();
  const [addresses, setAddresses] = useState([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newAddr, setNewAddr] = useState({ label: "", address: "", icon: "home" });
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  useScrollLock(showAddForm);

  useEffect(() => {
    const fetchAddresses = async () => {
      try {
        const { data } = await API.get("/auth/profile");
        setAddresses(data.addresses || []);
      } catch (err) {
        console.error("Failed to fetch addresses", err);
      } finally {
        setFetching(false);
      }
    };
    fetchAddresses();
  }, []);

  const handleSaveAddress = async () => {
    if (!newAddr.label || !newAddr.address) {
      toast({ title: "Please fill all fields", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      if (editingId) {
        const { data } = await API.put(`/auth/addresses/${editingId}`, newAddr);
        setAddresses(data);
        toast({ title: "Address Updated Successfully" });
      } else {
        const { data } = await API.post("/auth/addresses", newAddr);
        setAddresses(data); // Backend returns the updated addresses array
        toast({ title: "Address Added Successfully" });
      }
      handleCloseForm();
    } catch (err) {
      toast({ title: editingId ? "Failed to update address" : "Failed to add address", variant: "destructive" });
    }
    setLoading(false);
  };

  const handleEditClick = (addr) => {
    setEditingId(addr._id);
    setNewAddr({ label: addr.label, address: addr.address, icon: addr.icon });
    setShowAddForm(true);
  };

  const handleCloseForm = () => {
    setShowAddForm(false);
    setEditingId(null);
    setNewAddr({ label: "", address: "", icon: "home" });
  };

  const handleDelete = async (id) => {
    const ok = await confirm("This address will be removed from your saved list.", { title: "Delete this address?", confirmLabel: "Delete", destructive: true });
    if (!ok) return;
    try {
      await API.delete(`/auth/addresses/${id}`);
      setAddresses(addresses.filter(addr => addr._id !== id));
      toast({ title: "Address Deleted" });
    } catch (err) {
      toast({ title: "Failed to delete address", variant: "destructive" });
    }
  };

  const openAdd = () => { setEditingId(null); setNewAddr({ label: "", address: "", icon: "home" }); setShowAddForm(true); };
  const TYPES = [
    { id: "home", label: "Home", icon: Home },
    { id: "office", label: "Office", icon: Briefcase },
  ];

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 pb-24 md:pb-0">
      <PageHeader title="Saved addresses" subtitle="Manage your service locations" back="/profile"
        right={(
          <motion.button 
            whileTap={{ scale: 0.95 }} 
            onClick={openAdd}
            className="flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1.5 text-[13px] font-medium text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800"
          >
            <Plus className="h-4 w-4 text-blue-600 dark:text-blue-400" /> Add new
          </motion.button>
        )}
      />
      
      <main className="mx-auto max-w-2xl px-4 pb-6 pt-2">
        {fetching ? (
          <div className="space-y-3 animate-pulse">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-[92px] rounded-2xl bg-slate-100 dark:bg-slate-900"></div>
            ))}
          </div>
        ) : addresses.length === 0 ? (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center px-6 py-16 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-50 dark:bg-blue-500/10">
              <Map className="h-8 w-8 text-blue-600 dark:text-blue-400" />
            </div>
            <h3 className="mt-4 text-[17px] font-semibold text-slate-900 dark:text-white">No saved addresses</h3>
            <p className="mt-1 max-w-[260px] text-[13.5px] text-slate-500 dark:text-slate-400">Add your home or office address for quicker checkouts.</p>
            <button onClick={openAdd} className="mt-5 flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-blue-700">
              <Plus className="h-4 w-4" /> Add an address
            </button>
          </motion.div>
        ) : (
          <>
            <button type="button" onClick={openAdd}
              className="mb-2 flex w-full items-center gap-3 rounded-2xl border border-dashed border-slate-300 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400"><Plus className="h-5 w-5" /></span>
              <span className="text-[14.5px] font-medium text-blue-600 dark:text-blue-400">Add another address</span>
            </button>
            <p className="mb-1 mt-4 text-[13px] font-semibold text-slate-500 dark:text-slate-400">{addresses.length} saved</p>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              <AnimatePresence mode="popLayout">
                {addresses.map((addr) => {
                  const isOffice = addr.icon === "office";
                  const Icon = isOffice ? Briefcase : Home;
                  return (
                    <motion.div 
                      key={addr._id} 
                      layout
                      initial={{ opacity: 0 }} 
                      animate={{ opacity: 1 }} 
                      exit={{ opacity: 0, height: 0 }}
                      className="flex items-start gap-3 py-4"
                    >
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${isOffice ? "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400" : "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400"}`}>
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h3 className="truncate text-[15px] font-semibold text-slate-900 dark:text-white">{addr.label}</h3>
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{isOffice ? "Office" : "Home"}</span>
                        </div>
                        <p className="mt-0.5 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-400">{addr.address}</p>
                        <div className="mt-2.5 flex gap-2">
                          <button onClick={() => handleEditClick(addr)} title="Edit Address"
                            className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-[13px] font-medium text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800">
                            <Edit2 className="h-3.5 w-3.5" /> Edit
                          </button>
                          <button onClick={() => handleDelete(addr._id)} title="Delete Address"
                            className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-[13px] font-medium text-red-600 hover:bg-red-50 dark:border-slate-700 dark:text-red-400 dark:hover:bg-red-500/10">
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </>
        )}
      </main>

      {/* Add / edit address sheet */}
      <AnimatePresence>
        {showAddForm && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !loading && handleCloseForm()}
            className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
            <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 28, stiffness: 300 }}
              onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="addr-title"
              className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl dark:bg-slate-900 sm:rounded-3xl">
              <div className="flex items-center justify-between px-5 pb-2 pt-5">
                <h3 id="addr-title" className="text-[20px] font-semibold tracking-tight text-slate-900 dark:text-white">{editingId ? "Edit address" : "Add new address"}</h3>
                <button type="button" onClick={handleCloseForm} aria-label="Close"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-5 pt-2">
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-slate-700 dark:text-slate-300">Save as</label>
                  <div className="flex gap-2">
                    {TYPES.map(type => {
                      const Icon = type.icon;
                      const active = newAddr.icon === type.id;
                      return (
                        <button 
                          key={type.id} 
                          type="button"
                          onClick={() => setNewAddr({ ...newAddr, icon: type.id, label: newAddr.label && !["Home", "Office"].includes(newAddr.label) ? newAddr.label : type.label })} 
                          className={`flex items-center gap-1.5 rounded-full border px-4 py-2 text-[13.5px] font-medium transition-colors ${active
                            ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                            : "border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"}`}
                        >
                          <Icon className="h-4 w-4" /> {type.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label htmlFor="addr-label" className="mb-1.5 block text-[13px] font-medium text-slate-700 dark:text-slate-300">Label</label>
                  <input 
                    id="addr-label"
                    type="text" 
                    placeholder="e.g. Home, Office, Mom's house" 
                    value={newAddr.label} 
                    onChange={(e) => {
                      const val = e.target.value.replace(/[^a-zA-Z\s]/g, '');
                      setNewAddr({ ...newAddr, label: val });
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 text-[15px] text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white h-12" 
                  />
                </div>
                
                <div>
                  <label htmlFor="addr-full" className="mb-1.5 block text-[13px] font-medium text-slate-700 dark:text-slate-300">Complete address</label>
                  <textarea 
                    id="addr-full"
                    placeholder="Flat no., building, street, area, city" 
                    value={newAddr.address} 
                    onChange={(e) => {
                      const val = e.target.value.replace(/[^a-zA-Z0-9\s,\-\/\.]/g, '');
                      setNewAddr({ ...newAddr, address: val });
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 text-[15px] text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white resize-none py-3" 
                    rows={3} 
                  />
                </div>
              </div>

              <div className="flex gap-2.5 border-t border-slate-100 p-4 dark:border-slate-800">
                <button type="button" onClick={handleCloseForm} disabled={loading}
                  className="h-12 flex-1 rounded-xl border border-slate-300 text-[14.5px] font-semibold text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800">
                  Cancel
                </button>
                <motion.button 
                  whileTap={{ scale: 0.98 }}
                  onClick={handleSaveAddress} 
                  disabled={loading} 
                  className="h-12 flex-[1.6] rounded-xl bg-blue-600 text-[14.5px] font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
                >
                  {loading ? "Saving…" : (editingId ? "Save changes" : "Save address")}
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      
      <BottomNav />
    </div>
  );
};

export default Addresses;
