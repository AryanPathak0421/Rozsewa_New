import { useScrollLock } from "@/lib/scrollLock";
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, MapPin, Clock, CheckCircle, Bell, ArrowLeft, Trash2, X, Recycle } from 'lucide-react';
import PageHeader from '../../components/PageHeader';
import { useToast } from '@/components/ui/use-toast';
import api from '@/lib/api';
import { AnimatePresence, motion } from 'framer-motion';
import BottomNav from '../../components/BottomNav'; // Assuming BottomNav exists here or similar

const themeColors = {
  brand: { teal: '#347989', yellow: '#D68F35', orange: '#BB5F36' },
  primary: '#347989',
  button: '#347989'
};

// A Bazaar ad's status, as this page's tabs and colours know it.
const AD_STATUS = {
  pending_review: { as: 'pending', label: 'Under review' },
  live: { as: 'accepted', label: 'Live' },
  deal_locked: { as: 'accepted', label: 'Deal locked' },
  sold: { as: 'completed', label: 'Sold' },
  expired: { as: 'cancelled', label: 'Expired' },
  rejected: { as: 'cancelled', label: 'Rejected' },
  cancelled: { as: 'cancelled', label: 'Cancelled' },
};

const NotificationBell = () => (
    <button className="relative p-2 text-gray-600">
        <Bell className="w-6 h-6" />
    </button>
);
const UserScrapPage = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('active'); // 'active' | 'history'
  const [scraps, setScraps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedScrap, setSelectedScrap] = useState(null);
  useScrollLock(!!selectedScrap);

  useEffect(() => {
    fetchMyScrap();
  }, []);

  const fetchMyScrap = async () => {
    try {
      setLoading(true);
      // Posting from here creates a Bazaar ad; /scrap holds the older listings.
      const [ads, older] = await Promise.all([api.get('/bazaar/my-ads'), api.get('/scrap/my')]);
      const posted = (ads.data.data || []).map(ad => ({
        ...ad,
        isAd: true,
        status: AD_STATUS[ad.status]?.as || 'cancelled',
        label: AD_STATUS[ad.status]?.label || ad.status,
      }));
      setScraps([...posted, ...(older.data.data || [])]);
    } catch (err) {
      console.error(err);
      toast({ title: 'Failed to load scrap items', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };



  const handleDelete = async (e, id) => {
    e.stopPropagation(); // Prevent opening modal
    if (!window.confirm('Are you sure you want to delete this listing?')) return;

    try {
      const res = await api.delete(`/scrap/${id}`);
      if (res.data.success) {
        toast({ title: 'Listing deleted successfully' });
        setSelectedScrap(null);
        fetchMyScrap();
      }
    } catch (err) {
      console.error(err);
      toast({ title: err.response?.data?.message || 'Failed to delete listing', variant: 'destructive' });
    }
  };


  const activeScraps = scraps.filter(s => s.status === 'pending' || s.status === 'accepted');
  const historyScraps = scraps.filter(s => s.status === 'completed' || s.status === 'cancelled');

  const list = activeTab === 'active' ? activeScraps : historyScraps;
  const STATUS_TONE = {
    pending: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
    accepted: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
    completed: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    cancelled: 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-300',
  };

  return (
    <div className="min-h-screen bg-white pb-28 dark:bg-slate-950">
      <PageHeader
        title="Sell Scrap"
        subtitle="Your listings"
        back="/home"
        right={(
          <button
            type="button"
            onClick={() => navigate('/notifications')}
            aria-label="Notifications"
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Bell className="h-5 w-5" />
          </button>
        )}
      />

      <div className="mx-auto max-w-2xl px-4">
        {/* Tabs */}
        <div className="mt-1 grid grid-cols-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
          {[
            { id: 'active', label: 'Active listings', n: activeScraps.length },
            { id: 'history', label: 'History', n: historyScraps.length },
          ].map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-lg py-2 text-[13.5px] font-semibold transition-colors ${activeTab === t.id
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'}`}
            >
              {t.label}{!loading && <span className="ml-1 text-slate-400">({t.n})</span>}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="mt-4">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map(i => (
                <div key={i} className="flex gap-3 rounded-2xl border border-slate-100 p-3 dark:border-slate-800">
                  <div className="h-16 w-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
                  <div className="flex-1 space-y-2 pt-1">
                    <div className="h-4 w-40 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                    <div className="h-3 w-28 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                  </div>
                </div>
              ))}
            </div>
          ) : list.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-16 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-900">
                <Recycle className="h-8 w-8 text-slate-400" />
              </div>
              <p className="mt-4 text-[16px] font-semibold text-slate-900 dark:text-white">
                {activeTab === 'active' ? 'No active listings' : 'Nothing here yet'}
              </p>
              <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">
                {activeTab === 'active' ? 'List your scrap or used items and get an instant pickup.' : 'Sold, expired and cancelled listings show up here.'}
              </p>
              {activeTab === 'active' && (
                <button
                  type="button"
                  onClick={() => navigate('/scrap/add')}
                  className="mt-5 flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" /> List an item
                </button>
              )}
            </div>
          ) : (
            <ul className="space-y-3">
              {list.map(item => (
                <li key={item._id}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => (item.isAd ? navigate('/my-bazaar-ads') : setSelectedScrap(item))}
                    onKeyDown={(e) => e.key === 'Enter' && (item.isAd ? navigate('/my-bazaar-ads') : setSelectedScrap(item))}
                    className="cursor-pointer rounded-2xl border border-slate-200 p-3 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900"
                  >
                    <div className="flex gap-3">
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
                        {item.images && item.images[0]
                          ? <img src={item.images[0]} alt={item.title} className="h-full w-full object-cover" />
                          : <Recycle className="h-6 w-6 text-slate-400" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="line-clamp-1 text-[14.5px] font-semibold text-slate-900 dark:text-white">{item.title}</h3>
                          <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${STATUS_TONE[item.status] || STATUS_TONE.completed}`}>
                            {item.label || item.status}
                          </span>
                        </div>
                        {item.description && <p className="mt-0.5 line-clamp-1 text-[12.5px] text-slate-500 dark:text-slate-400">{item.description}</p>}
                        <div className="mt-2 flex items-center justify-between gap-2 text-[12px] text-slate-500 dark:text-slate-400">
                          <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> Listed {new Date(item.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                          {!item.isAd && item.status === 'accepted' && (
                            <span className="flex items-center gap-1 font-medium text-emerald-600"><CheckCircle className="h-3.5 w-3.5" /> Pickup confirmed</span>
                          )}
                          {!item.isAd && (item.status === 'pending' || item.status === 'cancelled') && (
                            <button
                              type="button"
                              onClick={(e) => handleDelete(e, item._id)}
                              className="flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
                              title="Delete listing"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* New listing */}
      <button
        type="button"
        onClick={() => navigate('/scrap/add')}
        aria-label="List an item"
        className="fixed bottom-24 right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg shadow-blue-600/30 transition-transform active:scale-95"
      >
        <Plus className="h-7 w-7" />
      </button>

      {/* Listing details */}
      <AnimatePresence>
        {selectedScrap && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedScrap(null)}
            className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4"
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              onClick={e => e.stopPropagation()}
              role="dialog"
              aria-label={selectedScrap.title}
              className="flex max-h-[85vh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-2xl dark:bg-slate-900 sm:rounded-3xl"
            >
              <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-5">
                <h2 className="text-[18px] font-semibold text-slate-900 dark:text-white">{selectedScrap.title}</h2>
                <button
                  type="button"
                  onClick={() => setSelectedScrap(null)}
                  aria-label="Close"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-5">
                <span className={`inline-block rounded-md px-2 py-0.5 text-[12px] font-semibold capitalize ${STATUS_TONE[selectedScrap.status] || STATUS_TONE.completed}`}>
                  {selectedScrap.label || selectedScrap.status}
                </span>

                {selectedScrap.images && selectedScrap.images.length > 0 && (
                  <div className="grid grid-cols-2 gap-2">
                    {selectedScrap.images.map((img, i) => (
                      <div key={i} className={`overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800 ${i === 0 && selectedScrap.images.length % 2 !== 0 ? 'col-span-2 aspect-video' : 'aspect-square'}`}>
                        <img src={img} alt="" className="h-full w-full object-cover" />
                      </div>
                    ))}
                  </div>
                )}

                {selectedScrap.description && (
                  <p className="rounded-xl bg-slate-50 p-3.5 text-[13.5px] leading-relaxed text-slate-700 dark:bg-slate-950 dark:text-slate-300">{selectedScrap.description}</p>
                )}

                <div>
                  <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-900 dark:text-white">
                    <MapPin className="h-4 w-4 text-red-500" /> Pickup address
                  </h3>
                  <div className="mt-1.5 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <p className="text-[13.5px] text-slate-800 dark:text-slate-200">{selectedScrap.address?.addressLine1}</p>
                    <p className="mt-0.5 text-[12px] text-slate-500">{[selectedScrap.address?.city, selectedScrap.address?.state].filter(Boolean).join(', ')}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[12px] text-slate-500 dark:text-slate-400">
                  <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> Posted {new Date(selectedScrap.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                  {selectedScrap.status === 'accepted' && <span className="font-medium text-emerald-600">Vendor assigned</span>}
                </div>
              </div>

              <div className="flex gap-2 border-t border-slate-100 p-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSelectedScrap(null)}
                  className="flex-1 rounded-xl border border-slate-300 py-3 text-[14px] font-semibold text-slate-900 dark:border-slate-700 dark:text-white"
                >
                  Back to listings
                </button>
                {(selectedScrap.status === 'pending' || selectedScrap.status === 'cancelled') && (
                  <button
                    type="button"
                    onClick={(e) => handleDelete(e, selectedScrap._id)}
                    className="flex items-center gap-1.5 rounded-xl bg-red-600 px-5 py-3 text-[14px] font-semibold text-white"
                  >
                    <Trash2 className="h-4 w-4" /> Delete
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default UserScrapPage;
