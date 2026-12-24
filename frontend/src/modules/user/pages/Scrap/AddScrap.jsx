import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2, MapPin, IndianRupee, Info } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { z } from "zod";
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import ScreenLoader from '@/components/ScreenLoader';
import PickerField from '@/modules/user/components/PickerField';
import AdPhotos, { photosProblem, readAdPhotos, forgetAdPhotos } from '@/modules/user/components/AdPhotos';

const loadRazorpay = () =>
  new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

// The answer, or a failure once it has taken too long.
const within = (ms, promise) => {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('took too long')), ms); })
  ]).finally(() => clearTimeout(timer));
};

const conditions = ['New', 'Like New', 'Good', 'Fair', 'Poor', 'Not Applicable'];

const adSchema = z.object({
  title: z.string().min(5, "Title must be at least 5 characters").max(100, "Title too long"),
  description: z.string().min(20, "Description must be at least 20 characters").max(2000, "Description too long"),
  category: z.string().min(2, "Category is required"),
  brand: z.string().optional(),
  condition: z.enum(['New', 'Like New', 'Good', 'Fair', 'Poor', 'Not Applicable']),
  price: z.number().min(0, "Price cannot be negative"),
  isNegotiable: z.boolean(),
  location: z.object({
    areaName: z.string().min(3, "Area name is required"),
    city: z.string().min(2, "City is required"),
    state: z.string().min(2, "State is required"),
    exactAddress: z.string().min(5, "Exact address is required"),
    houseNumber: z.string().optional()
  })
});

const AddScrap = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();

  const [categories, setCategories] = useState([]);
  // Admin-configurable (bazaar_rules.listingFee, AdminBazaar.jsx Settings tab)
  // — fetched fresh so the price shown always matches what the backend will
  // actually charge.
  const [listingFee, setListingFee] = useState(10);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    category: '',
    brand: '',
    condition: 'Good',
    price: '',
    isNegotiable: false,
    location: {
      areaName: '',
      city: '',
      state: '',
      exactAddress: '',
      houseNumber: '',
      coordinates: [0, 0] // Dummy for now without GPS
    }
  });

  const [dynamicFieldsData, setDynamicFieldsData] = useState({});
  // Every dynamic field configured for the category. A field pinned to one
  // subcategory (e.g. "Screen Size" for TVs only) should not show up while
  // filling out a Mobile ad in the same category, so what's actually
  // rendered is filtered from this by the subcategory chosen below.
  const [selectedCategoryFields, setSelectedCategoryFields] = useState([]);
  const [photos, setPhotos] = useState(() => readAdPhotos(user?._id));
  const [isUploading, setIsUploading] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const locationRun = useRef(0);

  const visibleFields = selectedCategoryFields.filter(
    f => !f.subCategory || f.subCategory === (formData.subCategory || '')
  );

  useEffect(() => {
    window.scrollTo(0, 0);
    fetchCategories();
    api.get('/bazaar/settings')
      .then(({ data }) => { if (data.success && data.data?.listingFee !== undefined) setListingFee(data.data.listingFee); })
      .catch(() => { /* keep the default shown above; postAd will still charge whatever the server says is current */ });
  }, []);

  const fetchCategories = async () => {
    try {
      const res = await api.get('/bazaar/categories');
      if (res.data.success && res.data.data.length > 0) {
        setCategories(res.data.data);
        setFormData(prev => ({ ...prev, category: res.data.data[0].name }));
        if (res.data.data[0].fields) {
          setSelectedCategoryFields(res.data.data[0].fields);
        }
      }
    } catch (err) {
      console.error("Failed to load categories", err);
    }
  };

  // When category changes, update the fields
  const handleCategoryChange = (catName) => {
    setFormData({ ...formData, category: catName, subCategory: '' });
    const cat = categories.find(c => c.name === catName);
    if (cat && cat.fields) {
      setSelectedCategoryFields(cat.fields);
    } else {
      setSelectedCategoryFields([]);
    }
    setDynamicFieldsData({}); // Reset dynamic fields on category change
  };

  // Removed automatic location fetch on mount. Added manual button instead.

  const handleFocus = (e) => {
    setTimeout(() => {
      e.target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 300);
  };

  const fetchLiveLocation = async () => {
    if (!("geolocation" in navigator)) {
      toast({ title: 'Geolocation is not supported by your browser', variant: 'destructive' });
      return;
    }

    document.activeElement?.blur?.(); // the keyboard would cover the loader
    const mine = ++locationRun.current;
    const cancelled = () => mine !== locationRun.current;
    setIsLocating(true);
    try {
      // Some phones never answer (GPS off, permission box left open), so each
      // wait has an end of its own.
      const pos = await within(20000, new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
      }));
      if (cancelled()) return;
      const { latitude: lat, longitude: lng } = pos.coords;
      setFormData(prev => ({ ...prev, location: { ...prev.location, coordinates: [lng, lat] } }));

      let data = null;
      try {
        data = await within(10000, fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`).then(res => res.json()));
      } catch (err) {
        console.error("Reverse geocoding failed", err);
      }
      if (cancelled()) return;
      if (!data?.address) {
        toast({ title: 'Location found, but not its address', description: 'Please type the address yourself.' });
        return;
      }
      setFormData(prev => ({
        ...prev,
        location: {
          ...prev.location,
          areaName: data.address.suburb || data.address.neighbourhood || data.address.residential || prev.location.areaName,
          city: data.address.city || data.address.town || data.address.county || prev.location.city,
          state: data.address.state || prev.location.state,
          exactAddress: data.display_name || prev.location.exactAddress
        }
      }));
      toast({ title: 'Location fetched successfully!' });
    } catch (err) {
      if (cancelled()) return;
      toast({
        title: 'Could not get your location',
        description: err?.code === 1
          ? 'Allow the location permission for RozSewa, then try again.'
          : 'Turn on location (GPS) on your phone and try again, or type the address.',
        variant: 'destructive'
      });
    } finally {
      if (!cancelled()) setIsLocating(false);
    }
  };

  const cancelLocation = () => { locationRun.current += 1; setIsLocating(false); };

  const handleCreate = async (e) => {
    e.preventDefault();

    const problem = photosProblem(photos);
    if (problem) {
      toast({ title: problem, variant: 'destructive' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // Validate Dynamic Fields
    for (const field of visibleFields) {
      if (field.required && !dynamicFieldsData[field.name]) {
        toast({ title: `${field.label} is required`, variant: 'destructive' });
        return;
      }
    }

    const payload = { ...formData, price: Number(formData.price), dynamicFields: dynamicFieldsData };
    const validationResult = adSchema.safeParse(payload);
    
    if (!validationResult.success) {
      toast({ title: validationResult.error.errors[0].message, variant: 'destructive' });
      return;
    }

    try {
      setIsUploading(true);

      const finalData = { ...payload, images: photos.map(p => p.url) };

      // Posting an ad costs a listing fee (admin-configurable) — collected
      // via Razorpay before the ad is created, the same pattern used for
      // every other paid action in the app (Checkout.jsx, TipSection.jsx).
      const sdkReady = await loadRazorpay();
      if (!sdkReady) {
        setIsUploading(false);
        toast({ title: 'Payment SDK failed to load. Are you online?', variant: 'destructive' });
        return;
      }

      const { data: order } = await api.post('/payment/order', { amount: listingFee, currency: 'INR', purpose: 'bazaar' });

      const options = {
        key: order.key || import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: order.amount,
        currency: order.currency,
        name: "RozSewa",
        description: `Listing fee for "${finalData.title}"`,
        order_id: order.id,
        handler: async (response) => {
          try {
            const res = await api.post('/bazaar/post', { ...finalData, ...response });
            if (res.data.success) {
              forgetAdPhotos(user?._id);
              toast({ title: 'Ad submitted for review!' });
              navigate('/bazaar');
            }
          } catch (err) {
            toast({ title: err.response?.data?.message || 'Failed to post ad', variant: 'destructive' });
          } finally {
            setIsUploading(false);
          }
        },
        modal: {
          // The images are already uploaded; closing without paying just
          // means no ad gets created from them, not an incomplete/broken one.
          ondismiss: () => setIsUploading(false),
        },
        prefill: {
          name: user?.name,
          email: user?.email,
          contact: user?.mobile,
        },
        theme: { color: "#2563eb" },
      };

      const paymentObject = new window.Razorpay(options);
      paymentObject.on('payment.failed', () => {
        setIsUploading(false);
        toast({ title: 'Payment Failed', description: 'Could not collect the listing fee. Please try again.', variant: 'destructive' });
      });
      paymentObject.open();
    } catch (err) {
      toast({ title: err.response?.data?.message || 'Failed to post ad', variant: 'destructive' });
      setIsUploading(false);
    }
  };

  const updateLocation = (field, value) => {
    setFormData(prev => ({ ...prev, location: { ...prev.location, [field]: value } }));
  };

  return (
    <div className="min-h-screen pb-20 relative bg-slate-50 dark:bg-slate-950">
      <ScreenLoader show={isLocating} title="Getting your location" text="This can take a few seconds." onCancel={cancelLocation} />
      <div className="relative z-10">
        <header className="sticky top-0 z-40 backdrop-blur-xl bg-white/70 dark:bg-slate-900/70 border-b border-black/[0.03] dark:border-white/[0.02] px-4 py-4 flex items-center gap-3">
          <button onClick={() => navigate('/scrap')} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800">
            <ArrowLeft className="w-5 h-5 text-slate-800 dark:text-white" />
          </button>
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-white">Post an Ad</h1>
            <p className="text-[11px] font-semibold text-slate-500">RozSewa Bazaar</p>
          </div>
        </header>

        <form onSubmit={handleCreate} className="p-4 space-y-4 pb-8 max-w-xl mx-auto">
          <AdPhotos owner={user?._id} photos={photos} setPhotos={setPhotos} disabled={isUploading} />

          {/* Details */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 space-y-4">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-white">Ad Details</h2>
            
            <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">Category</label>
                <PickerField label="Category" placeholder="Select Category" required value={formData.category} onChange={handleCategoryChange} options={categories.map(c => c.name)} />
                {(() => {
                  const selectedCat = categories.find(c => c.name === formData.category);
                  if (selectedCat && selectedCat.description) {
                    return <p className="text-[11px] text-slate-500 mt-1.5 px-1">{selectedCat.description}</p>;
                  }
                  return null;
                })()}
              </div>

            {(() => {
              const selectedCat = categories.find(c => c.name === formData.category);
              if (selectedCat && selectedCat.subCategories && selectedCat.subCategories.length > 0) {
                return (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Sub Category</label>
                    <PickerField label="Sub Category" placeholder="Select Sub Category" required value={formData.subCategory} onChange={v => setFormData({ ...formData, subCategory: v })} options={selectedCat.subCategories} />
                  </div>
                );
              }
              return null;
            })()}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Ad Title</label>
              <input type="text" className="w-full p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-medium outline-none dark:text-white" placeholder="Brand, model, key details" value={formData.title} onChange={e => setFormData({ ...formData, title: e.target.value })} onFocus={handleFocus} required />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Description (min 20 chars)</label>
              <textarea className="w-full p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-medium outline-none dark:text-white min-h-[100px]" placeholder="Include condition, features, reason for selling..." value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} onFocus={handleFocus} required />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Brand (Optional)</label>
                <input type="text" className="w-full p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-medium outline-none dark:text-white" placeholder="e.g. Apple, Sony" value={formData.brand} onChange={e => setFormData({ ...formData, brand: e.target.value })} onFocus={handleFocus} />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Condition</label>
                <PickerField label="Condition" placeholder="Select Condition" required value={formData.condition} onChange={v => setFormData({ ...formData, condition: v })} options={conditions} />
              </div>
            </div>

            {/* Dynamic Fields Section */}
            {visibleFields.length > 0 && (
              <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                <h3 className="text-sm font-semibold text-slate-800 dark:text-white">Additional Details</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {visibleFields.map((field) => (
                    <div key={field.name}>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        {field.label} {field.required && <span className="text-red-500">*</span>}
                      </label>
                      {field.type === 'text' && (
                        <input type="text" className="w-full p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-sm outline-none dark:text-white focus:border-blue-500"
                          value={dynamicFieldsData[field.name] || ''}
                          onChange={e => setDynamicFieldsData({...dynamicFieldsData, [field.name]: e.target.value})}
                          onFocus={handleFocus} required={field.required} />
                      )}
                      {field.type === 'number' && (
                        <input type="number" className="w-full p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-sm outline-none dark:text-white focus:border-blue-500"
                          value={dynamicFieldsData[field.name] || ''}
                          onChange={e => setDynamicFieldsData({...dynamicFieldsData, [field.name]: e.target.value})}
                          onFocus={handleFocus} required={field.required} />
                      )}
                      {field.type === 'textarea' && (
                        <textarea className="w-full p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-sm outline-none dark:text-white focus:border-blue-500 min-h-[80px]"
                          value={dynamicFieldsData[field.name] || ''}
                          onChange={e => setDynamicFieldsData({...dynamicFieldsData, [field.name]: e.target.value})}
                          onFocus={handleFocus} required={field.required} />
                      )}
                      {field.type === 'dropdown' && (
                        <PickerField label={field.label} placeholder={`Select ${field.label}`} required={field.required} value={dynamicFieldsData[field.name]}
                          onChange={v => setDynamicFieldsData({...dynamicFieldsData, [field.name]: v})} options={field.options} />
                      )}
                      {field.type === 'checkbox' && (
                        <label className="flex items-center gap-3 p-3 border border-slate-200 dark:border-slate-800 rounded-xl cursor-pointer">
                          <input type="checkbox" checked={!!dynamicFieldsData[field.name]} onChange={e => setDynamicFieldsData({...dynamicFieldsData, [field.name]: e.target.checked})} className="w-5 h-5 rounded text-blue-600 focus:ring-blue-500" />
                          <span className="text-sm font-bold text-slate-800 dark:text-white">{field.label}</span>
                        </label>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Pricing */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-white mb-4">Pricing</h2>
            <div className="space-y-4">
              <div className="relative">
                <IndianRupee className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input type="number" className="w-full pl-10 p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-base font-semibold outline-none dark:text-white" placeholder="0" value={formData.price} onChange={e => setFormData({ ...formData, price: e.target.value })} onFocus={handleFocus} required min="0" />
              </div>
              <label className="flex items-center gap-3 p-3 border border-slate-200 dark:border-slate-800 rounded-xl cursor-pointer">
                <input type="checkbox" checked={formData.isNegotiable} onChange={e => setFormData({ ...formData, isNegotiable: e.target.checked })} className="w-5 h-5 rounded text-blue-600 focus:ring-blue-500" />
                <span className="text-sm font-bold text-slate-800 dark:text-white">Price is Negotiable</span>
              </label>
            </div>
          </div>

          {/* Location details (Masked in public) */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-white flex items-center gap-2">
                <MapPin className="text-blue-600 w-4 h-4" /> Location Details
              </h2>
              <button
                type="button"
                onClick={fetchLiveLocation}
                className="text-[10px] font-bold bg-blue-50 text-blue-600 hover:bg-blue-100 px-3 py-1.5 rounded-lg flex items-center gap-1 transition-colors"
              >
                <MapPin className="w-3 h-3" /> Fetch Live Location
              </button>
            </div>
            
            <div className="flex items-start gap-2 bg-blue-50 dark:bg-blue-900/20 p-2.5 rounded-xl mb-4">
              <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <p className="text-[10px] font-semibold text-blue-800 dark:text-blue-300">Your exact address and phone number are hidden. Buyers will only see your Area Name and City.</p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Exact Full Address (Hidden)</label>
                <input type="text" className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 text-sm font-medium outline-none dark:text-white" placeholder="e.g. 42 MG Road, near Apollo" value={formData.location.exactAddress} onChange={e => updateLocation('exactAddress', e.target.value)} onFocus={handleFocus} required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Area Name (Public)</label>
                  <input type="text" className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 text-sm font-medium outline-none dark:text-white" placeholder="e.g. MG Road" value={formData.location.areaName} onChange={e => updateLocation('areaName', e.target.value)} onFocus={handleFocus} required />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">House No. (Hidden)</label>
                  <input type="text" className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 text-sm font-medium outline-none dark:text-white" placeholder="e.g. 42" value={formData.location.houseNumber} onChange={e => updateLocation('houseNumber', e.target.value)} onFocus={handleFocus} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">City (Public)</label>
                  <input type="text" className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 text-sm font-medium outline-none dark:text-white" placeholder="e.g. Mumbai" value={formData.location.city} onChange={e => updateLocation('city', e.target.value)} onFocus={handleFocus} required />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">State</label>
                  <input type="text" className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 text-sm font-medium outline-none dark:text-white" placeholder="e.g. MH" value={formData.location.state} onChange={e => updateLocation('state', e.target.value)} onFocus={handleFocus} required />
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button type="submit" disabled={isUploading} className="w-full py-4 rounded-2xl text-white font-semibold shadow-lg shadow-blue-200 dark:shadow-none active:scale-[0.98] transition-all disabled:opacity-50 disabled:scale-100 flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700">
              {isUploading ? (<><Loader2 className="animate-spin w-5 h-5" /><span>Processing...</span></>) : `Pay ₹${listingFee} & Post Ad`}
            </button>
            <p className="text-[10px] text-center font-semibold text-slate-500 mt-2">A one-time listing fee applies before your ad goes live for review.</p>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddScrap;
