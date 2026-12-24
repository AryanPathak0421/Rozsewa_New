import { Fragment, useState, useEffect, useMemo, useRef } from "react";
import { useScrollLock } from "@/lib/scrollLock";
import { useAuth } from "@/context/AuthContext";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Edit3, Trash2, X, Save, Loader2, Gift, Camera, Zap, CheckCircle2, Wrench, Search } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import ProviderTopNav from "@/modules/provider/components/ProviderTopNav";
import ProviderBottomNav from "@/modules/provider/components/ProviderBottomNav";
import { useToast } from "@/components/ui/use-toast";
import API from "@/lib/api";
import { useConfirm } from "@/hooks/useConfirm";
import OwnServices from "@/modules/provider/components/OwnServices";
import ServiceSearch, { matchServices } from "@/modules/provider/components/ServiceSearch";
import SubcategoryHeading from "@/modules/provider/components/SubcategoryHeading";
import { groupBySubcategory } from "@/lib/groupBySubcategory";
import HomeVisitNotice from "@/modules/provider/components/HomeVisitNotice";
import ServiceVisual from "@/components/ServiceVisual";
import { EmptyCard, MyComboCard, MyServiceCard, ServiceDetailSheet } from "@/modules/provider/components/MyServiceCards";

// How long a job takes. Every service used to be saved as "30 min" or
// "1 hour" without the partner ever being asked.
const DURATION_OPTIONS = ["15 min", "30 min", "45 min", "1 hour", "1.5 hours", "2 hours", "3 hours", "4 hours", "Half day", "Full day"];
const MAX_PRICE = 100000;

const SERVICE_TYPE_OPTIONS = [
  { id: 'home', label: 'Home Visit' },
  { id: 'shop', label: 'Shop Visit' },
  { id: '24x7', label: '24x7 Emergency' }
];

/** Where a service or combo is done: Home Visit / Shop Visit / 24x7. */
const ServiceTypePicker = ({ value, onChange, layout = "col" }) => {
  const current = Array.isArray(value) ? value : [value].filter(Boolean);
  return (
    <div className={layout === "row" ? "grid grid-cols-1 gap-2 sm:grid-cols-3" : "flex flex-col gap-2"} data-service-types>
      {SERVICE_TYPE_OPTIONS.map(type => {
        const on = current.includes(type.id);
        return (
          <label key={type.id} className={`flex items-center gap-3 p-3 rounded-2xl border cursor-pointer transition-all ${on ? 'border-primary bg-primary/5' : 'border-border bg-background'}`}>
            <input
              type="checkbox"
              className="hidden"
              checked={on}
              onChange={(e) => onChange(e.target.checked ? [...current, type.id] : current.filter(t => t !== type.id))}
            />
            <div className={`h-4 w-4 rounded-[6px] border flex items-center justify-center ${on ? 'border-primary bg-primary text-primary-foreground' : 'border-slate-300 dark:border-slate-600'}`}>
              {on && <CheckCircle2 className="h-3 w-3" />}
            </div>
            <span className="text-xs font-bold text-foreground">{type.label}</span>
          </label>
        );
      })}
    </div>
  );
};
// What the upload API accepts (config/cloudinary allowed_formats).
const PHOTO_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/heic", "image/heif"];
const MAX_PHOTO_MB = 10;
const nameKey = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const ProviderServices = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const confirm = useConfirm();
  const [services, setServices] = useState([]);
  const [combos, setCombos] = useState([]);
  // Lead-based category: the partner lists the services they do and gets
  // leads for them — there is no per-service price (or combo) to set.
  const [leadBased, setLeadBased] = useState(false);
  const [categoryServices, setCategoryServices] = useState([]);
  const [categoryName, setCategoryName] = useState("");
  const [loading, setLoading] = useState(true);
  const draft = JSON.parse(sessionStorage.getItem("provider-services-draft") || "{}");
  const [activeTab, setActiveTab] = useState(draft.activeTab || "services"); // "services" or "combos"
  const [showForm, setShowForm] = useState(draft.showForm || false);
  const [showComboForm, setShowComboForm] = useState(draft.showComboForm || false);
  const [errors, setErrors] = useState({});
  const [editId, setEditId] = useState(draft.editId || null);
  const [form, setForm] = useState(draft.form || { name: "", customName: "", description: "", basic: "", standard: "", premium: "", express: "", discountPercent: "", duration: "", serviceType: ["home"], visible: true, image: "", amenities: [], serviceDetails: [], subcategory: "" });
  const [viewService, setViewService] = useState(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  // A Sewak's Add Service: pick more of the category's services (Master Rate).
  const [showSewakAdd, setShowSewakAdd] = useState(false);
  const [sewakPicks, setSewakPicks] = useState([]);
  const [sewakQuery, setSewakQuery] = useState("");
  const [sewakAdding, setSewakAdding] = useState(false);

  useScrollLock(showForm || showComboForm || !!viewService || showSewakAdd);

  const [comboForm, setComboForm] = useState(draft.comboForm || { name: "", description: "", services: [], price: "", image: "", serviceType: ["home"] });

  useEffect(() => {
    sessionStorage.setItem("provider-services-draft", JSON.stringify({
      activeTab, showForm, showComboForm, editId, form, comboForm
    }));
  }, [activeTab, showForm, showComboForm, editId, form, comboForm]);

  const clearDraft = () => sessionStorage.removeItem("provider-services-draft");
  const [uploading, setUploading] = useState(false);
  const [serviceSubTab, setServiceSubTab] = useState("active"); // "active" or "hidden"
  const [togglingId, setTogglingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [newCustomService, setNewCustomService] = useState("");
  const [newAmenity, setNewAmenity] = useState("");
  const [newServiceDetail, setNewServiceDetail] = useState("");

  const { user, updateUser } = useAuth();

  // Services the backend flagged as locked behind an incomplete Skill Session.
  const skillGated = [...services, ...categoryServices].filter(
    (s, i, arr) => s?.locked && arr.findIndex(x => x.name === s.name) === i
  );

  // A Sewak offers the services they picked (Provider.subServices — what
  // customer search and Skill Sessions go by). Until they have picked any,
  // the whole category is listed, as before.
  const sewakPicked = user?.providerCategory === "sewak" && Array.isArray(user?.subServices) ? user.subServices : [];
  const sewakPickedKeys = new Set(sewakPicked.map(n => String(n).trim().toLowerCase()));
  const listedServices = sewakPickedKeys.size > 0
    ? services.filter(s => sewakPickedKeys.has(String(s.name).trim().toLowerCase()))
    : services;
  const sewakAddable = user?.providerCategory === "sewak"
    ? categoryServices.filter(c => Number(c.basePrice) > 0 && !sewakPickedKeys.has(String(c.name).trim().toLowerCase()))
    : [];

  // Offered, but closed until the trainer approves its starter kit.
  const kitGated = listedServices.filter(s => s.kitNeeded);

  const openSewakAdd = () => { setSewakPicks([]); setSewakQuery(""); setShowSewakAdd(true); };
  const toggleSewakPick = (name) =>
    setSewakPicks(prev => prev.includes(name) ? prev.filter(n => n !== name) : [...prev, name]);

  // Same endpoint as the dashboard's "Choose your services": it saves the
  // whole list, so the new picks go on top of what the Sewak already offers.
  // The current list is read fresh (the signed-in copy can lag, e.g. right
  // after login, and saving an old copy would drop services). A pick admin
  // has since hidden from Sewaks is left out; the endpoint refuses it.
  const saveSewakAdd = async () => {
    if (!sewakPicks.length || sewakAdding) return;
    setSewakAdding(true);
    try {
      const { data: me } = await API.get("/provider/profile");
      const available = new Set(categoryServices.map(c => c.name));
      const current = (Array.isArray(me?.subServices) ? me.subServices : []).filter(n => available.has(n));
      const subServices = [...current, ...sewakPicks.filter(n => !current.includes(n))];
      const { data } = await API.put("/provider/select-services", { subServices });
      updateUser({ subServices: data.subServices });
      setShowSewakAdd(false);
      toast({ title: sewakPicks.length === 1 ? "Service added" : `${sewakPicks.length} services added` });
    } catch (err) {
      toast({ title: "Couldn't add the service", description: err.response?.data?.message || "Please try again.", variant: "destructive" });
    } finally {
      setSewakAdding(false);
    }
  };

  useEffect(() => {
    fetchProviderInfoAndServices();
  }, [user]);

  // The partner's own photo for this service. Checked before it is sent
  // (the formats the upload API accepts, a sane size), shown at once, and
  // any failure is said under the photo, not only in a passing toast.
  const [photoPreview, setPhotoPreview] = useState("");
  const [photoError, setPhotoError] = useState("");
  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    e.target.value = ""; // the same file can be picked again after an error
    if (!file) return;

    const okType = PHOTO_TYPES.includes((file.type || "").toLowerCase()) || /\.(jpe?g|png|webp|heic)$/i.test(file.name || "");
    if (!okType) { setPhotoError("Use a JPG, PNG, WEBP or HEIC photo."); return; }
    if (file.size > MAX_PHOTO_MB * 1024 * 1024) { setPhotoError(`Photo is too large. Use one under ${MAX_PHOTO_MB} MB.`); return; }

    setPhotoError("");
    const preview = URL.createObjectURL(file);
    setPhotoPreview(preview);
    setUploading(true);
    try {
      const { compressImage } = await import('@/lib/imageCompression');
      const compressedFile = await compressImage(file, 800, 800, 0.7);

      const formData = new FormData();
      formData.append("image", compressedFile);

      const { data } = await API.post("/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      if (!data?.url) throw new Error("No image link returned");
      // A HEIC the browser couldn't convert is stored as HEIC, which most
      // browsers can't show; Cloudinary serves it as JPG under a .jpg link.
      const url = /res\.cloudinary\.com/.test(data.url) ? data.url.replace(/\.(heic|heif)(\?|$)/i, ".jpg$2") : data.url;
      setForm(prev => ({ ...prev, image: url }));
      toast({ title: "Photo uploaded", description: "Customers will see your photo on this service." });
    } catch (err) {
      setPhotoError(err.response?.data?.message || "Upload failed. Check your connection and try again.");
    } finally {
      setUploading(false);
      setPhotoPreview("");
      URL.revokeObjectURL(preview);
    }
  };

  const [allCategories, setAllCategories] = useState([]);
  const [subcategories, setSubcategories] = useState([]);
  const [subcategoryServices, setSubcategoryServices] = useState([]);

  useEffect(() => {
    const catName = form.category || categoryName;
    const catObj = allCategories.find(c => c.name === catName);
    if (catObj && catObj._id) {
      API.get(`/public/categories/${catObj._id}/subcategories`)
        .then(res => setSubcategories(res.data || []))
        .catch(() => setSubcategories([]));
    } else {
      setSubcategories([]);
    }
  }, [form.category, categoryName, allCategories]);

  useEffect(() => {
    const subName = form.subcategory;
    const subObj = subcategories.find(s => s.name === subName);
    if (subObj && subObj._id) {
      API.get(`/public/subcategories/${subObj._id}/services`)
        .then(res => setSubcategoryServices(res.data || []))
        .catch(() => setSubcategoryServices([]));
    } else {
      setSubcategoryServices([]);
    }
  }, [form.subcategory, subcategories]);

  // The services admin offers in this category (the same catalog customers
  // browse: Partner Program catalog rows plus the category's own list), each
  // with its subcategory and photo, so they can be shown grouped.
  const [catalog, setCatalog] = useState([]);
  const isSewakUser = user?.providerCategory === "sewak";
  const categoryObj = allCategories.find(c => c.name === categoryName);
  useEffect(() => {
    if (isSewakUser || !categoryObj?._id) return;
    let cancelled = false;
    API.get("/public/subcategories/all/services", {
      params: { categoryId: categoryObj._id, category: categoryObj.name, includeZeroPrice: "true" }
    })
      .then(({ data }) => {
        if (!cancelled) setCatalog((Array.isArray(data) ? data : []).filter(c => c.visibleTo !== "sewak"));
      })
      .catch(() => { if (!cancelled) setCatalog([]); });
    return () => { cancelled = true; };
  }, [categoryObj?._id, isSewakUser]);

  const catalogGroups = useMemo(() => {
    const groups = subcategories.map(sub => ({ key: String(sub._id), name: sub.name, image: sub.image, items: [] }));
    const other = { key: "other", name: subcategories.length ? "Other services" : categoryName, items: [] };
    for (const item of catalog) {
      const group = groups.find(g => (item.subcategoryId && g.key === String(item.subcategoryId)) || (item.subcategory && nameKey(g.name) === nameKey(item.subcategory)));
      (group || other).items.push(item);
    }
    return [...groups, other].filter(g => g.items.length > 0);
  }, [catalog, subcategories, categoryName]);

  const ownedService = (name) => services.find(sv => nameKey(sv.name) === nameKey(name));

  // The combo picker offers the same catalog (subcategory services included);
  // a Sewak has no partner catalog and keeps the category list.
  // A Sewak works at admin's Master Rate, so only services with one are offered.
  const comboCatalog = isSewakUser
    ? categoryServices.filter(c => Number(c.basePrice ?? c.price) > 0)
    : (catalog.length > 0 ? catalog : categoryServices);

  // A catalog service picked for a combo that the partner doesn't offer yet:
  // they enter its price and duration first. It used to be added on the spot
  // at the catalog price, or ₹299, for "1 hour".
  const [comboPending, setComboPending] = useState(null);
  const [comboSearch, setComboSearch] = useState("");
  // Every word typed is in the service's name or subcategory.
  const matchesComboSearch = (s) => {
    const inText = nameKey(`${s.name} ${s.subcategory || ""}`);
    return nameKey(comboSearch).split(/\s+/).every(word => inText.includes(word));
  };
  const comboChoices = comboCatalog.filter(c => (isSewakUser || c.visibleTo !== "sewak") && matchesComboSearch(c));
  const comboOwnChoices = services.filter(s => !comboCatalog.some(c => nameKey(c.name) === nameKey(s.name)) && matchesComboSearch(s));
  const addPendingToCombo = async () => {
    const { item, price, duration } = comboPending;
    const p = Number(price);
    let error = "";
    if (price === "" || !Number.isFinite(p) || p < 1) error = "Enter your price for this service";
    else if (p > MAX_PRICE) error = `Price can't be more than ₹${MAX_PRICE.toLocaleString("en-IN")}`;
    else if (!duration) error = "Choose how long the job takes";
    if (error) { setComboPending({ ...comboPending, error }); return; }
    setComboPending({ ...comboPending, error: "", saving: true });
    try {
      const { data } = await API.post("/services", {
        name: item.name,
        description: item.description || "",
        duration,
        visible: false, // offered only inside the combo until the partner shows it
        image: item.image || "",
        amenities: item.amenities || [],
        serviceDetails: item.serviceDetails || [],
        serviceType: Array.isArray(item.serviceType) && item.serviceType.length ? item.serviceType : ["home"],
        subcategory: item.subcategory || subcategories.find(sub => String(sub._id) === String(item.subcategoryId))?.name || undefined,
        category: categoryName,
        price: p
      });
      setServices(prev => [...prev, data]);
      setComboForm(prev => ({ ...prev, services: [...prev.services, data._id] }));
      setComboPending(null);
    } catch (err) {
      setComboPending(prev => prev && { ...prev, saving: false, error: err.response?.data?.message || "Couldn't add this service" });
    }
  };

  const fetchProviderInfoAndServices = async (showLoader = true) => {
    if (showLoader) setLoading(true);
    try {
      const [servicesRes, catRes] = await Promise.all([
        API.get("/services"),
        API.get("/provider/categories").catch(() => ({ data: [] }))
      ]);
      setServices(servicesRes.data.services || []);
      setCombos(servicesRes.data.combos || []);
      setCategoryServices(servicesRes.data.categoryServices || []);
      setCategoryName(servicesRes.data.categoryName || "Your Category");
      setLeadBased(!!servicesRes.data.leadBased);
      if (servicesRes.data.leadBased && !(servicesRes.data.combos || []).length) setActiveTab("services");
      setAllCategories(catRes.data || []);
    } catch (err) {
      toast({ title: "Failed to load data", variant: "destructive" });
    } finally {
      if (showLoader) setLoading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    const finalName = form.name === "custom" ? form.customName : form.name;

    const newErrors = {};
    // A subcategory is asked for only when the service sits in one: a catalog
    // service under "Other services" belongs to none, and demanding one made
    // it impossible to add.
    const inNoSubcategory = catalog.some(c => nameKey(c.name) === nameKey(finalName) && !c.subcategory && !c.subcategoryId);
    if (!editId && subcategories.length > 0 && !form.subcategory && !inNoSubcategory) newErrors.subcategory = "Choose a subcategory";
    if (!finalName) newErrors.name = "Service Name is required";
    const price = Number(form.price);
    if (!leadBased) {
      if (form.price === "" || form.price === undefined || form.price === null) newErrors.price = "Enter your price for this service";
      else if (!Number.isFinite(price) || price < 1) newErrors.price = "Price must be at least ₹1";
      else if (price > MAX_PRICE) newErrors.price = `Price can't be more than ₹${MAX_PRICE.toLocaleString("en-IN")}`;
      if (!form.duration) newErrors.duration = "Choose how long the job takes";
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    setErrors({});

    setSaving(true);

    const payload = {
      name: finalName,
      description: form.description,
      duration: form.duration,
      serviceType: form.serviceType && form.serviceType.length > 0 ? form.serviceType : ["home"],
      visible: form.visible,
      image: form.image,
      amenities: form.amenities || [],
      serviceDetails: form.serviceDetails || [],
      category: form.category || categoryName,
      subcategory: form.subcategory,
      // No price for a lead-based category; the server keeps none either.
      ...(leadBased ? {} : { price: Number(form.price) || 0 }),
      // A Sewak's price is fixed by RozSewa: no discount.
      ...(leadBased || user?.providerCategory === 'sewak' ? {} : { discountPercent: Number(form.discountPercent) || 0 }),
    };

    try {
      if (editId) {
        await API.put(`/services/${editId}`, payload);
        toast({ title: "Success!", description: "Service updated successfully." });
        fetchProviderInfoAndServices(false);
        resetForm();
      } else {
        await API.post("/services", payload);
        toast({ title: "Success!", description: "New service created successfully." });
        fetchProviderInfoAndServices(false);
        resetForm();
      }
    } catch (err) {
      toast({ title: "Save failed", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleComboSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (!comboForm.serviceType || comboForm.serviceType.length === 0) {
      toast({ title: "Choose where it's done", description: "Tick Home Visit, Shop Visit or 24x7 for this combo.", variant: "destructive" });
      return;
    }
    if (!comboForm.name || !comboForm.price || comboForm.services.length === 0) {
      toast({ title: "Missing fields", description: "Select services and enter price.", variant: "destructive" });
      return;
    }

    setSaving(true);

    try {
      if (editId) {
        await API.put(`/services/combos/${editId}`, comboForm);
        toast({ title: "Success!", description: "Combo updated successfully." });
        fetchProviderInfoAndServices(false);
        resetComboForm();
      } else {
        await API.post("/services/combos", comboForm);
        toast({ title: "Success!", description: "New combo created successfully." });
        fetchProviderInfoAndServices(false);
        resetComboForm();
      }
    } catch (err) {
      toast({ title: "Action failed", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  // A catalog service opens the full details form for the partner to fill
  // in: their own price and duration. ("Quick Add" used to add it at once at
  // the catalog price, or ₹299 when it had none.) One already added opens
  // for editing instead of being added twice.
  // A lead-based partner has no price to set, so there is nothing to fill in:
  // tapping a catalog service adds it straight away (the form was an extra
  // step that asked for nothing).
  const quickAdding = useRef(new Set());
  const quickAddLeadService = async (item) => {
    const key = nameKey(item.name);
    if (quickAdding.current.has(key)) return;
    quickAdding.current.add(key);
    try {
      await API.post("/services", {
        name: item.name,
        description: item.description || "",
        duration: "",
        serviceType: Array.isArray(item.serviceType) && item.serviceType.length ? item.serviceType : (item.serviceType ? [item.serviceType] : ["home"]),
        visible: true,
        image: item.image || "",
        amenities: item.amenities || [],
        serviceDetails: item.serviceDetails || [],
        category: categoryName,
        subcategory: item.subcategory || subcategories.find(sub => String(sub._id) === String(item.subcategoryId))?.name || "",
      });
      toast({ title: "Service added", description: `${item.name} — you will now get leads for it.` });
      await fetchProviderInfoAndServices(false);
    } catch (err) {
      toast({ title: "Could not add service", description: err.response?.data?.message || "Please try again.", variant: "destructive" });
    } finally {
      quickAdding.current.delete(key);
    }
  };

  const openServiceForm = (item) => {
    const existing = ownedService(item.name);
    if (existing) { handleEdit(existing); return; }
    if (leadBased) { quickAddLeadService(item); return; }
    setErrors({});
    setPhotoError("");
    setForm({
      name: item.name,
      customName: "",
      description: item.description || "",
      price: "",
      duration: "",
      visible: true,
      image: item.image || "",
      catalogImage: item.image || "",
      catalogDescription: item.description || "",
      amenities: item.amenities || [],
      serviceDetails: item.serviceDetails || [],
      serviceType: Array.isArray(item.serviceType) ? item.serviceType : (item.serviceType ? [item.serviceType] : ["home"]),
      subcategory: item.subcategory || subcategories.find(sub => String(sub._id) === String(item.subcategoryId))?.name || "",
      category: categoryName,
      suggestedPrice: Number(item.basePrice ?? item.price) > 0 ? Number(item.basePrice ?? item.price) : null,
    });
    setEditId(null);
    setShowForm(true);
  };

  const resetForm = () => { setForm({ name: "", customName: "", description: "", price: "", discountPercent: "", duration: "", visible: true, image: "", amenities: [], serviceDetails: [], subcategory: "" }); setShowForm(false); setEditId(null); setNewAmenity(""); setNewServiceDetail(""); clearDraft(); setErrors({}); };
  const resetComboForm = () => { setComboForm({ name: "", description: "", services: [], price: "", image: "", serviceType: ["home"] }); setComboPending(null); setComboSearch(""); setShowComboForm(false); setEditId(null); clearDraft(); setErrors({}); };

  const handleEdit = (s) => {
    const isCustom = !categoryServices.some(cat => cat.name === s.name) && !catalog.some(cat => nameKey(cat.name) === nameKey(s.name));
    setForm({
      name: isCustom ? "custom" : s.name,
      customName: isCustom ? s.name : "",
      description: s.description,
      // With a discount, the listed price is the one before it.
      price: s.originalPrice || s.price || "",
      discountPercent: s.discountPercent || "",
      duration: s.duration || "",
      visible: s.visible,
      image: s.image || "",
      amenities: s.amenities || [],
      serviceDetails: s.serviceDetails || [],
      serviceType: Array.isArray(s.serviceType) && s.serviceType.length ? s.serviceType : ["home"],
      subcategory: s.subcategory || "",
      catalogImage: catalog.find(c => nameKey(c.name) === nameKey(s.name))?.image || ""
    });
    setErrors({});
    setPhotoError("");
    setEditId(s._id);
    setShowForm(true);
  };

  const handleEditCombo = (c) => {
    setComboForm({
      name: c.name,
      description: c.description,
      services: c.services.map(s => s._id),
      price: c.price,
      image: c.image || "",
      // A combo saved before types existed opens as Home Visit.
      serviceType: Array.isArray(c.serviceType) && c.serviceType.length ? c.serviceType : ["home"]
    });
    setEditId(c._id);
    setShowComboForm(true);
  };

  const handleDeleteCombo = async (id) => {
    const ok = await confirm("Customers will no longer see this combo.", { title: "Remove this combo?", confirmLabel: "Remove", destructive: true });
    if (!ok) return;
    try {
      await API.delete(`/services/combos/${id}`);
      toast({ title: "Combo Removed" });
      fetchProviderInfoAndServices(false);
    } catch (err) {
      toast({ title: "Delete failed", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      const ok = await confirm("Customers will no longer see this service.", { title: "Remove this service?", confirmLabel: "Remove", destructive: true });
      if (!ok) return;
      await API.delete(`/services/${id}`);
      toast({ title: "Service Removed" });
      fetchProviderInfoAndServices(false);
    } catch (err) {
      toast({ title: "Delete failed", variant: "destructive" });
    }
  };

  const toggleVisibility = async (s) => {
    setTogglingId(s._id);
    try {
      await API.put(`/services/${s._id}`, { visible: !s.visible });
      setServices(prev => prev.map(x => (x._id === s._id ? { ...x, visible: !s.visible } : x)));
      toast(s.visible
        ? { title: `${s.name} is hidden`, description: "Customers can't book it on its own now." }
        : { title: `${s.name} is on sale`, description: "Customers can book it now." });
    } catch (err) {
      toast({ title: "Could not change it", description: err.response?.data?.message || "Please try again.", variant: "destructive" });
    } finally {
      setTogglingId(null);
    }
  };

  const hiddenCount = listedServices.filter(s => !s.visible).length;
  // The last hidden one shown again: back to the services on sale.
  const shownTab = hiddenCount > 0 ? serviceSubTab : "active";
  const shownServices = listedServices.filter(s => (shownTab === "active" ? s.visible : !s.visible));

  return (
    <div className="min-h-screen bg-background pb-20 md:pb-0">
      {!showForm && !showComboForm && <ProviderTopNav title="My services" />}
      <main className="mx-auto max-w-3xl px-4 pb-6 pt-3 md:pt-8 space-y-6">
        {!loading && !isSewakUser && <HomeVisitNotice services={services} />}
        <div className="flex flex-col gap-6">
          {leadBased && (
            <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900/50 bg-indigo-50 dark:bg-indigo-950/30 p-4 text-left" data-lead-based-note>
              <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-300">Lead-based category</p>
              <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                Add the services you do. You get customer leads for these services — no price is needed here; you agree the price with the customer after unlocking a lead.
              </p>
            </div>
          )}
          {/* Combos need prices; a lead-based partner keeps the tab only to
              manage combos made before the category moved to leads. */}
          {(!leadBased || combos.length > 0) && (
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-muted/70 p-1 ring-1 ring-border/60">
            {["services", "combos"].map((t) => {
              const active = activeTab === t;
              const count = t === "services" ? listedServices.length : combos.length;
              return (
                <button
                  key={t}
                  onClick={() => setActiveTab(t)}
                  aria-pressed={active}
                  className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-[14px] font-semibold transition-colors ${active ? "bg-white text-slate-900 shadow-sm dark:bg-white/10 dark:text-white" : "text-muted-foreground hover:text-foreground"}`}
                >
                  <span className="truncate">{t === "services" ? "Services" : "Combos"}</span>
                  <span className={`min-w-[1.4rem] rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none ${active ? "bg-primary/10 text-primary" : "bg-background/70 text-muted-foreground"}`}>{count}</span>
                </button>
              );
            })}
          </div>
          )}

          {user?.providerCategory !== 'sewak' && (
            <div className="flex items-center justify-between gap-3 px-1">
              <p className="min-w-0 text-[13.5px] leading-snug text-slate-500 dark:text-slate-400">
                {activeTab === "services" ? "What customers can book from you" : "Two or more services at one lower price"}
              </p>
              <motion.button whileTap={{ scale: 0.96 }} onClick={() => { activeTab === "services" ? (resetForm(), setShowForm(true)) : (resetComboForm(), setShowComboForm(true)) }}
                className="flex shrink-0 items-center gap-1.5 h-11 rounded-xl bg-blue-600 px-4 text-[14px] font-semibold text-white transition-colors hover:bg-blue-700">
                <Plus className="h-4 w-4" /> {activeTab === "services" ? "Add service" : "Create combo"}
              </motion.button>
            </div>
          )}
          {/* A Sewak's combos come from admin, so only services can be added. */}
          {user?.providerCategory === 'sewak' && activeTab === "services" && (
            <div className="flex items-center justify-between gap-3 px-1">
              <p className="min-w-0 text-[13.5px] leading-snug text-slate-500 dark:text-slate-400">What customers can book from you</p>
              <motion.button whileTap={{ scale: 0.96 }} onClick={openSewakAdd} data-sewak-add-service
                className="flex shrink-0 items-center gap-1.5 h-11 rounded-xl bg-blue-600 px-4 text-[14px] font-semibold text-white transition-colors hover:bg-blue-700">
                <Plus className="h-4 w-4" /> Add service
              </motion.button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" aria-label="Loading your services">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="flex gap-3 rounded-2xl border border-slate-200 p-3 dark:border-white/10">
                <div className="h-[76px] w-[76px] shrink-0 animate-pulse rounded-xl bg-slate-100 dark:bg-white/10" />
                <div className="flex-1 space-y-2.5 pt-2">
                  <div className="h-3.5 w-3/5 animate-pulse rounded bg-slate-100 dark:bg-white/10" />
                  <div className="h-3.5 w-2/5 animate-pulse rounded bg-slate-100 dark:bg-white/10" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* Skill Session gate — services held until training is complete */}
            {skillGated.length > 0 && !showForm && !showComboForm && (
              <motion.button
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={() => navigate("/provider/skill-sessions")}
                className="mb-6 w-full flex items-center gap-3 rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 p-4 text-left hover:border-amber-300 transition-colors"
              >
                <div className="rounded-xl bg-white dark:bg-amber-950/60 p-2.5 shrink-0">
                  <Zap className="h-5 w-5 text-amber-600" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-amber-600">
                    Skill Session Required
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                    {skillGated.length} service{skillGated.length === 1 ? "" : "s"} waiting on training:{" "}
                    {skillGated.map(s => s.name).slice(0, 2).join(", ")}
                    {skillGated.length > 2 ? ` +${skillGated.length - 2} more` : ""}
                  </p>
                </div>
                <span className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white">
                  Book
                </span>
              </motion.button>
            )}

            {kitGated.length > 0 && !showForm && !showComboForm && (
              <Link to="/provider/kit-store" data-kit-gated
                className="mb-6 flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left dark:border-white/10 dark:bg-white/[0.04]">
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-semibold text-foreground">Starter kit needed</p>
                  <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                    No jobs yet for {kitGated.map(s => `${s.name} (${s.kitNeeded})`).slice(0, 3).join(", ")}{kitGated.length > 3 ? ` +${kitGated.length - 3} more` : ""}
                  </p>
                </div>
                <span className="shrink-0 rounded-lg bg-blue-600 px-3 py-1.5 text-[12.5px] font-semibold text-white">See kits</span>
              </Link>
            )}

            {/* Hidden ones are still sold inside combos. The switch is only worth
                showing once there is one. */}
            {activeTab === "services" && hiddenCount > 0 && (
              <div className="flex gap-2">
                {[["active", "On sale", listedServices.length - hiddenCount], ["hidden", "Hidden", hiddenCount]].map(([id, label, count]) => (
                  <button key={id} type="button" onClick={() => setServiceSubTab(id)} aria-pressed={shownTab === id}
                    className={`h-9 rounded-full border px-3.5 text-[13px] font-medium transition-colors ${shownTab === id ? "border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-500/15 dark:text-blue-200" : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"}`}>
                    {label} · {count}
                  </button>
                ))}
              </div>
            )}
            {activeTab === "services" && shownTab === "hidden" && (
              <p className="text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">Customers can't book these on their own. They are still sold inside your combos.</p>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {activeTab === "services" && shownServices.length === 0 && (
                <EmptyCard icon={Wrench} title={listedServices.length ? "Nothing on sale" : "No services yet"}
                  text={listedServices.length ? "All your services are hidden. Show one so customers can book it." : "Add what you do, with your price, so customers can find and book you."} />
              )}
              {activeTab === "services" && groupBySubcategory(shownServices).map(group => (
                <Fragment key={group.key}>
                  <SubcategoryHeading group={group} className="col-span-full pt-2" />
                  {group.items.map(s => (
                    <MyServiceCard key={s._id} s={s} categoryName={categoryName} leadBased={leadBased} canEdit={!isSewakUser} busy={togglingId === s._id}
                      onOpen={() => setViewService(s)} onEdit={() => handleEdit(s)} onToggle={() => toggleVisibility(s)} onRemove={() => handleDelete(s._id)} />
                  ))}
                </Fragment>
              ))}
              {activeTab === "combos" && combos.length === 0 && (
                <EmptyCard icon={Gift} title="No combos yet" text={isSewakUser ? "RozSewa has not made a combo for your category yet." : "Put two or more services together at a lower price. Customers often book more this way."} />
              )}
              {activeTab === "combos" && combos.map(c => (
                <MyComboCard key={c._id} c={c} canEdit={!isSewakUser} onEdit={() => handleEditCombo(c)} onRemove={() => handleDeleteCombo(c._id)} />
              ))}
            </div>

            {/* Catalog for this category, grouped by subcategory */}
            {catalogGroups.length > 0 && !showForm && !showComboForm && activeTab === "services" && !isSewakUser && (
              <section className="space-y-5 mb-8">
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50/70 px-3.5 py-3 dark:border-blue-900/40 dark:bg-blue-950/20">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-blue-600 shadow-sm dark:bg-blue-950/60">
                      <Gift className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate text-sm font-semibold text-foreground">Catalog for {categoryName}</h2>
                      <p className="text-[12.5px] text-muted-foreground">Pick a service to add it</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white">Tap to add</span>
                </div>
                {catalogGroups.map(group => (
                  <div key={group.key} className="space-y-2.5">
                    <div className="flex items-center gap-2 px-1">
                      {group.image && <img src={group.image} alt="" className="h-6 w-6 rounded-md object-cover" />}
                      <h3 className="text-[11px] font-semibold text-foreground">{group.name}</h3>
                      <span className="text-[12.5px] text-muted-foreground">{group.items.length}</span>
                    </div>
                    <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide -mx-1 px-1">
                      {group.items.map(item => {
                        const owned = ownedService(item.name);
                        const suggested = Number(item.basePrice ?? item.price) > 0 ? Number(item.basePrice ?? item.price) : null;
                        return (
                          <motion.button
                            key={item._id || item.name}
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            onClick={() => openServiceForm(item)}
                            className={`w-36 shrink-0 overflow-hidden rounded-2xl border text-left transition-all ${owned ? "border-blue-500/60 bg-blue-50/60 dark:bg-blue-950/30" : "border-border bg-card hover:border-blue-500"}`}
                          >
                            <div className="relative h-20 w-full bg-muted">
                              <ServiceVisual src={item.image} name={item.name} hint={`${item.description || ""} ${categoryName}`} iconClassName="h-7 w-7" />
                              {owned && (
                                <span className="absolute top-1.5 right-1.5 flex items-center gap-1 rounded-full bg-blue-600 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow">
                                  <CheckCircle2 className="h-2.5 w-2.5" /> Added
                                </span>
                              )}
                            </div>
                            <div className="p-2.5">
                              <p className="text-[11px] font-semibold leading-tight text-foreground line-clamp-2">{item.name}</p>
                              <p className="mt-1 text-[11px] font-bold text-blue-600">
                                {leadBased ? (owned ? "You get leads for this" : "Tap to add") : (owned ? `Your price ₹${owned.price}` : (suggested ? `Catalog ₹${suggested}` : "Set your price"))}
                              </p>
                              <p className="mt-1.5 flex items-center gap-1 text-[10.5px] font-semibold text-muted-foreground">
                                {owned ? <><Edit3 className="h-2.5 w-2.5" /> Edit</> : <><Plus className="h-2.5 w-2.5" /> {leadBased ? "Add now" : "Add details"}</>}
                              </p>
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </section>
            )}

            {activeTab === "services" && !isSewakUser && (
              <OwnServices leadBased={leadBased} subcategories={subcategories} durations={DURATION_OPTIONS} typeOptions={SERVICE_TYPE_OPTIONS} />
            )}
          </>
        )}
      </main>

      <AnimatePresence>
        {showForm && (
          <motion.div key="service-form-modal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
            <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }} transition={{ type: "tween", duration: 0.3 }}
              className="w-full bg-card max-w-md mx-auto rounded-2xl overflow-hidden border border-border shadow-2xl flex flex-col max-h-[90vh]">
              <div className="flex items-center justify-between border-b border-border px-5 py-3 bg-card shrink-0">
                <h3 className="text-lg font-semibold">{editId ? "Edit Service" : "Add Service"}</h3>
                <button type="button" onClick={resetForm} className="rounded-full h-10 w-10 flex items-center justify-center hover:bg-muted transition-colors"><X className="h-5 w-5" /></button>
              </div>
              <form onSubmit={handleSave} className="p-6 space-y-5 overflow-y-auto flex-1">
                <div className="text-left">
                  <label className="block text-[12.5px] mb-2 text-muted-foreground">Service Photo</label>
                  {(() => {
                    // Which photo customers will see: the partner's own upload, or
                    // the RozSewa catalog photo for this service. The form used to
                    // show either with nothing saying which, and replacing it
                    // needed a hover a phone can't do.
                    const shown = photoPreview || form.image;
                    const isCatalog = !!form.image && !photoPreview && form.image === form.catalogImage;
                    const canUseCatalog = !!form.catalogImage && form.image !== form.catalogImage;
                    return (
                      <div className="space-y-2" data-service-photo={photoPreview ? "uploading" : !form.image ? "none" : isCatalog ? "catalog" : "own"}>
                        <div className="relative h-48 w-full overflow-hidden rounded-2xl bg-muted/50 border-2 border-dashed border-border">
                          {shown ? (
                            <img src={shown} alt="Service" className="h-full w-full object-cover" />
                          ) : (
                            <label className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-2">
                              <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary"><Camera className="h-6 w-6" /></div>
                              <span className="text-[12.5px] text-muted-foreground">Upload a photo of your work</span>
                              <span className="text-[10.5px] font-bold text-muted-foreground">JPG, PNG, WEBP · up to {MAX_PHOTO_MB} MB</span>
                              <input type="file" accept="image/jpeg,image/png,image/webp,image/heic" className="hidden" onChange={handleImageUpload} disabled={uploading} />
                            </label>
                          )}
                          {uploading && (
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-white" /></div>
                          )}
                          {shown && !uploading && (
                            <span className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10.5px] font-semibold shadow ${isCatalog ? "bg-white/90 text-slate-700" : "bg-blue-600 text-white"}`}>
                              {isCatalog ? "RozSewa catalog photo" : "Your photo"}
                            </span>
                          )}
                        </div>
                        <p className="text-[12.5px] text-muted-foreground">
                          {!form.image
                            ? "No photo yet: customers see a service icon until you add one."
                            : isCatalog
                              ? "Customers see this catalog photo. Upload your own to show your work."
                              : "Customers see this photo on this service."}
                        </p>
                        {photoError && <p className="text-[11px] font-bold text-rose-500">{photoError}</p>}
                        <div className="flex flex-wrap gap-2">
                          <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-[11px] font-semibold text-white ${uploading ? "opacity-50 pointer-events-none" : ""}`}>
                            <Camera className="h-3.5 w-3.5" /> {form.image && !isCatalog ? "Replace photo" : "Upload your photo"}
                            <input type="file" accept="image/jpeg,image/png,image/webp,image/heic" className="hidden" onChange={handleImageUpload} disabled={uploading} />
                          </label>
                          {canUseCatalog && (
                            <button type="button" disabled={uploading} onClick={() => { setForm({ ...form, image: form.catalogImage }); setPhotoError(""); }}
                              className="rounded-xl border border-border px-3 py-2 text-[11px] font-semibold text-muted-foreground hover:bg-muted disabled:opacity-50">
                              Use catalog photo
                            </button>
                          )}
                          {form.image && (
                            <button type="button" disabled={uploading} onClick={() => { setForm({ ...form, image: "" }); setPhotoError(""); }}
                              className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-[11px] font-semibold text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50">
                              <Trash2 className="h-3.5 w-3.5" /> Remove
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="text-left">
                  <label className="block text-[12.5px] mb-2 text-muted-foreground">Category *</label>
                  <select
                    disabled
                    value={categoryName}
                    className="w-full rounded-2xl border border-border bg-slate-50 dark:bg-slate-900 p-4 text-xs font-bold focus:outline-none appearance-none cursor-not-allowed opacity-80"
                  >
                    <option value={categoryName}>{categoryName}</option>
                  </select>
                </div>

                {subcategories.length > 0 && (
                  <div className="text-left">
                    <label className="block text-[12.5px] mb-2 text-muted-foreground">Subcategory *</label>
                    <select
                      disabled={!!editId}
                      value={form.subcategory || ""}
                      onChange={e => {
                        // While editing, the service itself stays (its name can't be
                        // changed); only its subcategory is set.
                        if (editId) {
                          setForm({ ...form, subcategory: e.target.value });
                          setErrors(prev => ({ ...prev, subcategory: undefined }));
                          return;
                        }
                        setForm({
                          ...form,
                          subcategory: e.target.value,
                          name: "",
                          price: "",
                          image: form.image && form.image !== form.catalogImage ? form.image : "",
                          catalogImage: "",
                          description: form.description && form.description !== form.catalogDescription ? form.description : "",
                          catalogDescription: "",
                          suggestedPrice: null
                        });
                        setErrors(prev => ({ ...prev, subcategory: undefined, name: undefined }));
                      }}
                      className={`w-full rounded-2xl border ${errors.subcategory ? 'border-rose-500' : 'border-border'} p-4 text-xs font-bold focus:border-primary focus:outline-none appearance-none ${!!editId ? 'bg-slate-50 dark:bg-slate-900 cursor-not-allowed opacity-80' : 'bg-background'}`}
                    >
                      <option value="">Select a subcategory...</option>
                      {subcategories.map(sub => (
                        <option key={sub._id} value={sub.name}>{sub.name}</option>
                      ))}
                    </select>
                    {errors.subcategory && <p className="text-[11px] text-rose-500 font-bold mt-1">{errors.subcategory}</p>}
                  </div>
                )}

                <div className="text-left">
                  <label className="block text-[12.5px] mb-2 text-muted-foreground">Service Name *</label>
                  <div className="relative space-y-3">
                    <select
                      disabled={!!editId}
                      value={form.name}
                      onChange={e => {
                        const val = e.target.value;
                        let currentSvcs = [];
                        if (form.subcategory && subcategoryServices.length > 0) {
                          currentSvcs = subcategoryServices;
                        } else {
                          const selectedCatName = form.category || categoryName;
                          const selectedCatObj = allCategories.find(c => c.name === selectedCatName);
                          currentSvcs = (selectedCatName === categoryName)
                            ? categoryServices
                            : (selectedCatObj?.services || categoryServices);
                        }
                        const selected = currentSvcs.find(s => s.name === val);
                        const isSewak = user?.providerCategory === 'sewak';
                        const p = selected?.basePrice !== undefined ? selected?.basePrice : selected?.price;
                        setErrors(prev => ({ ...prev, name: undefined }));
                        setForm({
                          ...form,
                          name: val,
                          customName: "",
                          // A partner sets their own price; the catalog's is offered as a suggestion.
                          price: isSewak ? p : "",
                          suggestedPrice: !isSewak && Number(p) > 0 ? Number(p) : null,
                          // The new service's photo and description replace the
                          // previous service's; the partner's own upload or text stays.
                          image: form.image && form.image !== form.catalogImage ? form.image : (selected?.image || ""),
                          catalogImage: selected?.image || "",
                          description: form.description && form.description !== form.catalogDescription ? form.description : (selected?.description || ""),
                          catalogDescription: selected?.description || "",
                          amenities: selected?.amenities || [],
                          serviceDetails: selected?.serviceDetails || [],
                          serviceType: Array.isArray(selected?.serviceType) ? selected.serviceType : (selected?.serviceType ? [selected.serviceType] : ["home"])
                        });
                      }}
                      className={`w-full rounded-2xl border border-border p-4 text-xs font-bold focus:border-primary focus:outline-none appearance-none ${!!editId ? 'bg-slate-50 dark:bg-slate-900 cursor-not-allowed opacity-80' : 'bg-background'}`}
                    >
                      <option value="">Select a service...</option>
                      {(() => {
                        if (form.subcategory && subcategoryServices.length > 0) return subcategoryServices;
                        const catName = form.category || categoryName;
                        if (catName === categoryName) return categoryServices;
                        return allCategories.find(c => c.name === catName)?.services || categoryServices;
                      })().filter(s => {
                        const p = s.basePrice !== undefined ? s.basePrice : s.price;
                        if (user?.providerCategory !== 'sewak' && s.visibleTo === 'sewak') return false;
                        return user?.providerCategory !== 'sewak' || Number(p) > 0;
                      }).concat(
                        // Editing a service that isn't in the current list (e.g. from
                        // a subcategory catalog) still shows its name.
                        editId && form.name ? [{ name: form.name, label: form.name === "custom" ? form.customName : form.name, _id: "__current" }] : []
                      ).filter((s, i, list) => list.findIndex(x => x.name === s.name) === i).map(s => (
                        <option key={s._id || s.name} value={s.name}>{s.label || s.name}</option>
                      ))}
                    </select>
                    {errors.name && <p className="text-[11px] text-rose-500 font-bold mt-1">{errors.name}</p>}
                  </div>
                </div>

                <div className="text-left">
                  <label className="block text-[12.5px] mb-2 text-muted-foreground">Description</label>
                  <textarea rows={2} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
                    className="w-full rounded-2xl border border-border bg-background p-4 text-xs font-bold focus:border-primary focus:outline-none" placeholder="Describe the service..." />
                </div>

                <div className="grid grid-cols-2 gap-3 text-left">
                  <div>
                    {!leadBased && (<>
                    <label className="block text-[12.5px] mb-2 text-muted-foreground flex items-center justify-between">
                      Service Price (₹) *
                      {user?.providerCategory === 'sewak' && <span className="text-[10.5px] text-blue-600 bg-blue-50 dark:bg-blue-950/40 px-1 rounded">Master Rate</span>}
                    </label>
                    <input type="number" min="1" max={MAX_PRICE} inputMode="numeric" placeholder="Your price" value={form.price} onChange={e => { setForm({ ...form, price: e.target.value }); setErrors(prev => ({ ...prev, price: undefined })); }}
                      onFocus={(e) => setTimeout(() => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300)}
                      readOnly={user?.providerCategory === 'sewak'}
                      className={`w-full rounded-2xl border ${errors.price ? 'border-rose-500' : 'border-border'} p-4 text-xs font-semibold focus:border-primary focus:outline-none ${user?.providerCategory === 'sewak' ? 'bg-slate-50 cursor-not-allowed opacity-80' : 'bg-background'}`} />
                    {errors.price && <p className="text-[11px] text-rose-500 font-bold mt-1">{errors.price}</p>}
                    {user?.providerCategory !== 'sewak' && (
                      <div className="mt-3" data-discount-field>
                        <label className="block text-[12.5px] mb-2 text-muted-foreground">Discount (%) <span className="normal-case tracking-normal font-bold">optional</span></label>
                        <input type="number" min="0" max="90" inputMode="numeric" placeholder="0" value={form.discountPercent ?? ""}
                          onChange={e => { const v = e.target.value; if (v === "" || (Number(v) >= 0 && Number(v) <= 90)) setForm({ ...form, discountPercent: v }); }}
                          className="w-full rounded-2xl border border-border bg-background p-4 text-xs font-semibold focus:border-primary focus:outline-none" />
                        {Number(form.discountPercent) > 0 && Number(form.price) > 0 && (
                          <p className="mt-1.5 text-[11px] font-bold text-blue-600" data-discount-preview>
                            Customers pay ₹{Math.max(1, Math.round(Number(form.price) * (100 - Number(form.discountPercent)) / 100))} <span className="text-muted-foreground line-through">₹{Number(form.price)}</span> · {Math.round(Number(form.discountPercent))}% off
                          </p>
                        )}
                      </div>
                    )}
                    {!errors.price && form.suggestedPrice && String(form.price) !== String(form.suggestedPrice) && user?.providerCategory !== 'sewak' && (
                      <button type="button" onClick={() => setForm({ ...form, price: String(form.suggestedPrice) })}
                        className="mt-1.5 text-[11px] font-bold text-blue-600 hover:underline">
                        Use catalog price ₹{form.suggestedPrice}
                      </button>
                    )}
                    </>)}

                    <label className={`block text-[12.5px] mb-2 text-muted-foreground ${leadBased ? '' : 'mt-4'}`}>Time / Duration {leadBased ? '(optional)' : '*'}</label>
                    <select
                      value={form.duration || ""}
                      onChange={e => { setForm({ ...form, duration: e.target.value }); setErrors(prev => ({ ...prev, duration: undefined })); }}
                      className={`w-full rounded-2xl border ${errors.duration ? 'border-rose-500' : 'border-border'} bg-background p-4 text-xs font-bold focus:border-primary focus:outline-none appearance-none`}
                    >
                      <option value="">How long does it take?</option>
                      {[...DURATION_OPTIONS, ...(form.duration && !DURATION_OPTIONS.includes(form.duration) ? [form.duration] : [])].map(d => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                    {errors.duration && <p className="text-[11px] text-rose-500 font-bold mt-1">{errors.duration}</p>}
                  </div>
                  <div>
                    <label className="block text-[12.5px] mb-2 text-muted-foreground">Service Types</label>
                    <ServiceTypePicker value={form.serviceType} onChange={(serviceType) => setForm({ ...form, serviceType })} />
                  </div>
                </div>

                <div className="text-left">
                  <label className="block text-[12.5px] mb-2 text-muted-foreground">Amenities / Inclusions</label>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="text"
                      value={newAmenity}
                      onChange={e => setNewAmenity(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          if (newAmenity.trim()) {
                            setForm({ ...form, amenities: [...(form.amenities || []), newAmenity.trim()] });
                            setNewAmenity("");
                          }
                        }
                      }}
                      className="flex-1 rounded-2xl border border-border bg-background p-4 text-xs font-bold focus:border-primary focus:outline-none"
                      placeholder="e.g. Bringing own equipment"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (newAmenity.trim()) {
                          setForm({ ...form, amenities: [...(form.amenities || []), newAmenity.trim()] });
                          setNewAmenity("");
                        }
                      }}
                      className="rounded-2xl bg-slate-100 dark:bg-slate-800 px-6 font-semibold text-[11px] hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                    >
                      Add
                    </button>
                  </div>
                  {form.amenities && form.amenities.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-3">
                      {form.amenities.map((amenity, idx) => (
                        <div key={idx} className="flex items-center gap-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/30 px-3 py-1.5 text-[11px] font-bold text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-800">
                          {amenity}
                          <button
                            type="button"
                            onClick={() => setForm({ ...form, amenities: form.amenities.filter((_, i) => i !== idx) })}
                            className="ml-1 text-blue-500 hover:text-blue-700 dark:hover:text-blue-200"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="text-left">
                  <label className="block text-[12.5px] mb-2 text-muted-foreground">Service Details / Inclusions</label>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="text"
                      value={newServiceDetail}
                      onChange={e => setNewServiceDetail(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          if (newServiceDetail.trim()) {
                            setForm({ ...form, serviceDetails: [...(form.serviceDetails || []), newServiceDetail.trim()] });
                            setNewServiceDetail("");
                          }
                        }
                      }}
                      className="flex-1 rounded-2xl border border-border bg-background p-4 text-xs font-bold focus:border-primary focus:outline-none"
                      placeholder="e.g. Deep cleaning of all surfaces"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (newServiceDetail.trim()) {
                          setForm({ ...form, serviceDetails: [...(form.serviceDetails || []), newServiceDetail.trim()] });
                          setNewServiceDetail("");
                        }
                      }}
                      className="rounded-2xl bg-slate-100 dark:bg-slate-800 px-6 font-semibold text-[11px] hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                    >
                      Add
                    </button>
                  </div>
                  {form.serviceDetails && form.serviceDetails.length > 0 && (
                    <div className="flex flex-col gap-2 mt-3">
                      {form.serviceDetails.map((detail, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/30 px-3 py-2 text-[11px] font-bold text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-800">
                          <span>{idx + 1}. {detail}</span>
                          <button
                            type="button"
                            onClick={() => setForm({ ...form, serviceDetails: form.serviceDetails.filter((_, i) => i !== idx) })}
                            className="ml-1 text-blue-500 hover:text-blue-700 dark:hover:text-blue-200"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="text-left bg-muted/50 p-4 rounded-2xl flex items-center justify-between border border-border">
                  <div>
                    <p className="text-xs font-semibold text-foreground">Visible on Public Shop</p>
                    <p className="text-[12.5px] text-muted-foreground mt-0.5">Turn off to use only in Combos</p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" className="sr-only peer" checked={form.visible} onChange={(e) => setForm({ ...form, visible: e.target.checked })} />
                    <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                  </label>
                </div>

                <motion.button disabled={saving || uploading} whileTap={{ scale: 0.97 }} type="submit"
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary h-16 text-xs font-semibold text-primary-foreground shadow-2xl shadow-primary/30 disabled:opacity-50 disabled:cursor-not-allowed">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {saving ? "Saving..." : editId ? "Update Service" : "Add Service"}
                </motion.button>
              </form>
            </motion.div>
          </motion.div>
        )}
        {showComboForm && (
          <motion.div key="combo-form-modal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
            <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }} transition={{ type: "tween", duration: 0.3 }}
              className="w-full bg-card max-w-md mx-auto rounded-2xl overflow-hidden border border-border shadow-2xl flex flex-col max-h-[90vh]">
              <div className="flex items-center justify-between border-b border-border px-5 py-3 bg-card shrink-0 text-foreground">
                <h3 className="text-lg font-semibold">{editId ? "Edit Combo" : "Create Combo"}</h3>
                <button type="button" onClick={resetComboForm} className="rounded-full h-10 w-10 flex items-center justify-center hover:bg-muted transition-colors"><X className="h-5 w-5" /></button>
              </div>
              <form onSubmit={handleComboSave} className="p-6 space-y-5 overflow-y-auto flex-1">
                <div className="text-left">
                  <label className="block text-[12.5px] mb-2 text-muted-foreground">Banner Image</label>
                  <div className="group relative h-40 w-full overflow-hidden rounded-2xl bg-blue-50 dark:bg-blue-950/20 border-2 border-dashed border-blue-200 dark:border-blue-800/50">
                    {comboForm.image ? (
                      <>
                        <img src={comboForm.image} className="h-full w-full object-cover" />
                        <button type="button" onClick={() => setComboForm({ ...comboForm, image: "" })} className="absolute top-2 right-2 h-8 w-8 rounded-full bg-white dark:bg-slate-800 text-rose-500 shadow-md flex items-center justify-center"><X className="h-4 w-4" /></button>
                      </>
                    ) : (
                      <label className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-1 group-hover:bg-blue-100/30 transition-all">
                        {uploading ? <Loader2 className="h-6 w-6 animate-spin text-blue-600" /> : <Camera className="h-6 w-6 text-blue-400" />}
                        <span className="text-[11px] font-semibold text-blue-600">Upload Banner</span>
                        <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                          const file = e.target.files[0];
                          if (!file) return;
                          setUploading(true);
                          try {
                            const { compressImage } = await import('@/lib/imageCompression');
                            const compressedFile = await compressImage(file, 800, 800, 0.7);
                            const fd = new FormData(); fd.append("image", compressedFile);
                            const { data } = await API.post("/upload", fd, { headers: { "Content-Type": "multipart/form-data" } });
                            setComboForm({ ...comboForm, image: data.url });
                          } catch { toast({ title: "Upload Failed" }); }
                          finally { setUploading(false); }
                        }} />
                      </label>
                    )}
                  </div>
                </div>

                <div className="text-left">
                  <label className="block text-[12.5px] mb-2 text-muted-foreground">Bundle Name *</label>
                  <input required value={comboForm.name} onChange={e => setComboForm({ ...comboForm, name: e.target.value })}
                    className="w-full rounded-2xl border border-border bg-background p-4 text-xs font-bold focus:border-blue-500" placeholder="e.g. Full Home Cleaning Pack" />
                </div>

                <div className="text-left">
                  <label className="block text-[12.5px] mb-2 text-muted-foreground">Included Services * (Select Multiple)</label>
                  <div className="relative mb-2">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input type="text" inputMode="search" value={comboSearch} onChange={e => setComboSearch(e.target.value)} data-combo-search
                      onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }}
                      placeholder="Search services" aria-label="Search services"
                      className="h-11 w-full rounded-xl border border-border bg-background pl-10 pr-10 text-[14px] focus:border-blue-500 focus:outline-none" />
                    {comboSearch && (
                      <button type="button" onClick={() => setComboSearch("")} aria-label="Clear search" className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-muted"><X className="h-4 w-4" /></button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 max-h-56 overflow-y-auto p-4 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 min-h-[100px]">
                    {comboChoices.map((catSvc, i) => {
                      const existingSvc = ownedService(catSvc.name);
                      const isSelected = existingSvc && comboForm.services.includes(existingSvc._id);
                      const isAdded = !!existingSvc;
                      const isPending = comboPending && comboPending.item.name === catSvc.name;

                      return (
                        <button
                          key={catSvc._id || i}
                          type="button"
                          onClick={() => {
                            if (!isAdded) {
                              setComboPending(isPending ? null : { item: catSvc, price: "", duration: "", error: "" });
                              return;
                            }
                            setComboForm({
                              ...comboForm,
                              services: isSelected ? comboForm.services.filter(id => id !== existingSvc._id) : [...comboForm.services, existingSvc._id]
                            });
                          }}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all flex items-center gap-1.5 ${isSelected
                            ? "bg-blue-600 text-white border-blue-700 shadow-sm"
                            : isAdded
                              ? "bg-white dark:bg-emerald-900/40 text-emerald-600 border-emerald-100 dark:border-emerald-800"
                              : isPending
                                ? "bg-amber-50 dark:bg-amber-900/30 text-amber-700 border-amber-300"
                                : "bg-white dark:bg-slate-900 text-slate-400 border-dashed border-slate-300 dark:border-slate-700 "
                            }`}
                        >
                          {!isAdded && <Plus className="h-2.5 w-2.5" />}
                          {catSvc.name}
                          {isSelected && <div className="h-1.5 w-1.5 rounded-full bg-white animate-pulse ml-1" />}
                        </button>
                      );
                    })}
                    {/* Render Custom Services */}
                    {comboOwnChoices.map((customSvc, i) => {
                      const isSelected = comboForm.services.includes(customSvc._id);
                      return (
                        <button
                          key={`custom-${i}`}
                          type="button"
                          onClick={() => {
                            const selected = comboForm.services.includes(customSvc._id);
                            setComboForm({
                              ...comboForm,
                              services: selected ? comboForm.services.filter(id => id !== customSvc._id) : [...comboForm.services, customSvc._id]
                            });
                          }}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all flex items-center gap-1.5 ${isSelected
                            ? "bg-blue-600 text-white border-blue-700 shadow-sm"
                            : "bg-white dark:bg-blue-900/40 text-blue-600 border-blue-100 dark:border-blue-800"
                            }`}
                        >
                          {customSvc.name} (Custom)
                          {isSelected && <div className="h-1.5 w-1.5 rounded-full bg-white animate-pulse ml-1" />}
                        </button>
                      );
                    })}
                    {comboSearch.trim() && comboChoices.length === 0 && comboOwnChoices.length === 0 && (
                      <p className="w-full py-4 text-center text-[13px] text-slate-500" data-combo-no-match>No service matches “{comboSearch.trim()}”.</p>
                    )}
                    {comboCatalog.length === 0 && services.length === 0 && (
                      <p className="text-[11px] font-bold text-slate-400 text-center w-full py-4">Loading catalog...</p>
                    )}
                  </div>
                  {comboForm.services.length > 0 && (
                    <p className="mt-2 text-[12.5px] text-muted-foreground" data-combo-selected>
                      Selected ({comboForm.services.length}): {comboForm.services.map(id => services.find(s => s._id === id)?.name).filter(Boolean).join(", ")}
                    </p>
                  )}
                  {comboPending && (
                    <div className="mt-3 rounded-2xl border border-amber-300 bg-amber-50/60 dark:bg-amber-950/20 p-4 space-y-3">
                      <p className="text-[11px] font-semibold text-foreground">
                        Add “{comboPending.item.name}” to your services
                        <span className="block text-[12.5px] text-muted-foreground mt-0.5">Set your price and time for it; it's added to this combo.</span>
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <input type="number" min="1" max={MAX_PRICE} inputMode="numeric" placeholder="Your price ₹"
                          value={comboPending.price}
                          onChange={e => setComboPending({ ...comboPending, price: e.target.value, error: "" })}
                          className="w-full rounded-xl border border-border bg-background p-3 text-xs font-bold focus:border-blue-500 focus:outline-none" />
                        <select value={comboPending.duration}
                          onChange={e => setComboPending({ ...comboPending, duration: e.target.value, error: "" })}
                          className="w-full rounded-xl border border-border bg-background p-3 text-xs font-bold focus:border-blue-500 focus:outline-none">
                          <option value="">Duration</option>
                          {DURATION_OPTIONS.map(d => <option key={d} value={d}>{d}</option>)}
                        </select>
                      </div>
                      {Number(comboPending.item.basePrice ?? comboPending.item.price) > 0 && String(comboPending.price) !== String(comboPending.item.basePrice ?? comboPending.item.price) && (
                        <button type="button" onClick={() => setComboPending({ ...comboPending, price: String(comboPending.item.basePrice ?? comboPending.item.price), error: "" })}
                          className="text-[11px] font-bold text-blue-600 hover:underline">
                          Use catalog price ₹{comboPending.item.basePrice ?? comboPending.item.price}
                        </button>
                      )}
                      {comboPending.error && <p className="text-[11px] text-rose-500 font-bold">{comboPending.error}</p>}
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setComboPending(null)}
                          className="flex-1 rounded-xl border border-border py-2.5 text-[11px] font-semibold text-muted-foreground">Cancel</button>
                        <button type="button" disabled={comboPending.saving} onClick={addPendingToCombo}
                          className="flex-1 rounded-xl bg-blue-600 py-2.5 text-[11px] font-semibold text-white disabled:opacity-60">
                          {comboPending.saving ? "Adding..." : "Add to combo"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="text-left">
                  <label className="block text-[12.5px] mb-2 text-muted-foreground">Service Types *</label>
                  <ServiceTypePicker layout="row" value={comboForm.serviceType} onChange={(serviceType) => setComboForm({ ...comboForm, serviceType })} />
                </div>

                <div className="text-left">
                  <label className="block text-[12.5px] mb-2 text-muted-foreground">Combo Display Price ₹ *</label>
                  <input type="number" required value={comboForm.price} onChange={e => setComboForm({ ...comboForm, price: e.target.value })}
                    className="w-full rounded-2xl border border-border bg-background p-4 text-xs font-semibold focus:border-blue-500" placeholder="Bundle Price" />
                </div>

                <motion.button disabled={saving || uploading} whileTap={{ scale: 0.97 }} type="submit"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 h-16 text-[14.5px] font-semibold text-white shadow-sm disabled:opacity-50 disabled:cursor-not-allowed">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {saving ? "Saving..." : editId ? "Update Combo" : "Launch Combo Offer"}
                </motion.button>
              </form>
            </motion.div>
          </motion.div>
        )}

        {/* Sewak: Add Service — pick from the category's services */}
        <AnimatePresence key="sewak-add-presence">
          {showSewakAdd && (
            <motion.div key="sewak-add-service-modal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto" data-sewak-add-modal>
              <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }} transition={{ type: "tween", duration: 0.3 }}
                className="w-full bg-card max-w-md mx-auto rounded-2xl overflow-hidden border border-border shadow-2xl flex flex-col max-h-[90vh]">
                <div className="flex items-center justify-between border-b border-border px-5 py-3 bg-card shrink-0">
                  <h3 className="text-lg font-semibold">Add Service</h3>
                  <button type="button" onClick={() => setShowSewakAdd(false)} className="rounded-full h-10 w-10 flex items-center justify-center hover:bg-muted transition-colors"><X className="h-5 w-5" /></button>
                </div>
                <div className="flex-1 overflow-y-auto p-5 space-y-2">
                  <p className="text-[12.5px] text-muted-foreground">{categoryName} services · Master Rate</p>
                  {sewakAddable.length > 6 && <ServiceSearch value={sewakQuery} onChange={setSewakQuery} />}
                  {sewakAddable.length > 0 && matchServices(sewakAddable, sewakQuery).length === 0 && (
                    <p className="py-6 text-center text-[13.5px] text-muted-foreground">No service matches "{sewakQuery.trim()}".</p>
                  )}
                  {sewakAddable.length === 0 ? (
                    <div className="rounded-2xl border-2 border-dashed border-border p-8 text-center">
                      <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500/60 mb-2" />
                      <p className="text-sm font-semibold text-muted-foreground">You already offer every service in {categoryName}.</p>
                    </div>
                  ) : groupBySubcategory(matchServices(sewakAddable, sewakQuery)).map(group => (
                    <div key={group.key} className="space-y-2">
                      <SubcategoryHeading group={group} className="pt-2" />
                      {group.items.map(c => {
                    const picked = sewakPicks.includes(c.name);
                    // Live already: this one opens only with its starter kit.
                    if (c.kitNeeded && user?.status === "verified") return (
                      <Link key={c._id || c.name} to="/provider/kit-store" data-sewak-add-kit
                        className="flex w-full items-center gap-3 rounded-2xl border border-border bg-muted/40 p-3 text-left">
                        <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-muted opacity-60">
                          <ServiceVisual src={c.image} name={c.name} hint={c.description || ""} iconClassName="h-5 w-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-foreground">{c.name}</span>
                          <span className="block text-[12.5px] text-muted-foreground">Opens with the {c.kitNeeded}</span>
                        </span>
                        <span className="shrink-0 text-[12.5px] font-semibold text-blue-600 dark:text-blue-400">See kit</span>
                      </Link>
                    );
                    return (
                      <button key={c._id || c.name} type="button" onClick={() => toggleSewakPick(c.name)} data-sewak-add-option
                        className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors ${picked ? "border-blue-500 bg-blue-50 dark:bg-blue-950/30" : "border-border hover:bg-muted"}`}>
                        <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-muted">
                          <ServiceVisual src={c.image} name={c.name} hint={c.description || ""} iconClassName="h-5 w-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-foreground">{c.name}</span>
                          <span className="block text-[11px] font-bold text-emerald-600">₹{Number(c.basePrice)}{c.locked ? " · Skill Session needed" : ""}</span>
                        </span>
                        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${picked ? "border-blue-500 bg-blue-500 text-white" : "border-slate-300 dark:border-slate-600"}`}>
                          {picked && <CheckCircle2 className="h-3.5 w-3.5" />}
                        </span>
                      </button>
                    );
                      })}
                    </div>
                  ))}
                </div>
                {sewakAddable.length > 0 && (
                  <div className="border-t border-border p-4 shrink-0">
                    <button type="button" onClick={saveSewakAdd} disabled={!sewakPicks.length || sewakAdding}
                      className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 text-xs font-semibold text-primary-foreground disabled:opacity-50">
                      {sewakAdding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                      {sewakPicks.length > 1 ? `Add ${sewakPicks.length} Services` : "Add Service"}
                    </button>
                  </div>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* View Service Details Modal */}
        <AnimatePresence key="view-service-presence">
          {viewService && (
            <ServiceDetailSheet key="view-service-modal" s={viewService} categoryName={categoryName} leadBased={leadBased} canEdit={!isSewakUser}
              onEdit={() => { const s = viewService; setViewService(null); handleEdit(s); }} onClose={() => setViewService(null)} />
          )}
        </AnimatePresence>
      </AnimatePresence>
      <ProviderBottomNav />
    </div>
  );
};

export default ProviderServices;
