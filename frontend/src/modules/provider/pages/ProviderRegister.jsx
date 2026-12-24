import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import * as LucideIcons from "lucide-react";
import {
  Store, User, Phone, MapPin, Briefcase, ArrowRight, ArrowLeft, Loader2,
  ShieldCheck, CreditCard, Gift, CheckCircle, Navigation, Clock,
  Car, Building, GraduationCap, Home, Utensils, HardHat, Truck, Wrench, Star, FileText, Camera, Upload, Image as ImageIcon, ChevronRight, X, Building2,
  Layers, Sparkles, Map, Heart, Smartphone, Lock, Eye, EyeOff
} from "lucide-react";
import logoImg from "@/assets/RozSewa.png";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/context/AuthContext";
import API from "@/lib/api";
import AddressLocator from "@/modules/provider/components/AddressLocator";
import KycBadge from "@/modules/provider/components/KycBadge";
import { loadRazorpay } from "@/lib/loadRazorpay";
import useSelfieCamera from "@/hooks/useSelfieCamera";
import { validateEmail, sanitizeEmail } from "@/lib/emailValidation";
import { validatePhone, sanitizePhone } from "@/lib/phoneValidation";
import { validateName, sanitizeName, sanitizeNameOnChange } from "@/lib/nameValidation";
import SubcategoryHeading from "../components/SubcategoryHeading";
import { groupBySubcategory } from "@/lib/groupBySubcategory";
import { ACCOUNT_TYPES, partnerModelsFor, isModelFor, categoryFitsModel } from "../data/partnerModels";


const DESIGNATIONS = ["Owner", "Partner", "Director", "Manager", "Other"];
const UDYAM = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/;

// What is sent to create the account.
const signupPayload = (form, coordinates) => ({
  ...form,
  accountType: form.type,
  ...(form.type === "business" ? {
    businessDetails: { staffCount: form.staffCount, designation: form.designation, shopPhoto: form.shopPhoto, udyam: form.udyam || "" }
  } : {}),
  location: { type: "Point", coordinates }
});

const ProviderRegister = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { signup } = useAuth();
  const [step, setStep] = useState(() => {
    const saved = sessionStorage.getItem("providerRegStep");
    return saved ? parseInt(saved, 10) : 1;
  });

  useEffect(() => {
    if (step >= 3 && step < 10 && (!formData.type || !formData.businessType)) {
      setStep(2);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (step === 10) {
      sessionStorage.removeItem("providerRegStep");
      sessionStorage.removeItem("providerRegData");
      sessionStorage.removeItem("providerRegCoords");
      sessionStorage.removeItem("providerRegStatus");
    } else {
      sessionStorage.setItem("providerRegStep", step.toString());
    }
  }, [step]);
  // Kept with the rest of the draft: a page that is reloaded half-way through
  // registration used to lose the located point and save [0, 0], and a partner
  // with no location is never matched for nearby work.
  const [coords, setCoords] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem("providerRegCoords") || "null");
      if (Array.isArray(saved) && saved.length === 2 && saved.every(Number.isFinite)) return saved;
    } catch { /* an unreadable draft just starts again */ }
    return [0, 0];
  });
  const [isLoading, setIsLoading] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(null);
  const [otpSent, setOtpSent] = useState(false);
  const [otpTimer, setOtpTimer] = useState(0);

  useEffect(() => {
    let interval;
    if (otpTimer > 0) {
      interval = setInterval(() => {
        setOtpTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [otpTimer]);


  const [categories, setCategories] = useState([]);
  const [fetchingCats, setFetchingCats] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [formData, setFormData] = useState(() => {
    const saved = sessionStorage.getItem("providerRegData");
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return {
      mobile: "",
      otp: "",
      type: "", // Account type: "individual" | "business"
      businessType: "",
      vendorType: "", // Category ID
      subServices: [],
      ownerName: "",
      email: "",
      shopName: "",
      gst: "",
      staffCount: "",
      designation: "",
      shopPhoto: "",
      udyam: "",
      kycAadhaar: "",
      kycAadhaarPhoto: "",
      kycAadhaarBackPhoto: "",
      kycPanNumber: "",
      kycPanPhoto: "",
      profileImage: "",
      serviceRadius: "5",
      serviceModes: ["home"],
      registrationType: "individual",
      referredBy: "",
      address: "",
      city: "",
      state: "",
      pincode: "",
      password: "",
      confirmPassword: "",
      bankDetails: {
        accountNumber: "",
        ifscCode: "",
        bankName: "",
        accountHolderName: "",
      }
    };
  });

  useEffect(() => {
    if (step !== 10) {
      sessionStorage.setItem("providerRegData", JSON.stringify(formData));
    }
  }, [formData, step]);

  const [verificationStatus, setVerificationStatus] = useState(() => {
    const saved = sessionStorage.getItem("providerRegStatus");
    if (saved) {
      try { return JSON.parse(saved); } catch(e) {}
    }
    return {
      aadhaar: false,
      pan: false,
      gst: false,
      bank: false,
      email: false
    };
  });

  useEffect(() => {
    if (step !== 10) {
      sessionStorage.setItem("providerRegStatus", JSON.stringify(verificationStatus));
    }
  }, [verificationStatus, step]);
  const [emailOtp, setEmailOtp] = useState("");
  const [showEmailOtpField, setShowEmailOtpField] = useState(false);
  const [verifying, setVerifying] = useState({ aadhaar: false, pan: false, gst: false, bank: false, email: false });
  // Bank step: a message under each field, plus one under the buttons.
  const [bankErrors, setBankErrors] = useState({});
  const [aadhaarSessionId, setAadhaarSessionId] = useState("");
  const [aadhaarOtp, setAadhaarOtp] = useState("");

  const formDataRef = useRef(formData);
  // The final submit runs once: a second tap (or a tap during a slow reply)
  // used to send the registration twice, and the second one came back
  // "Mobile number is already registered" though the first had worked.
  const submittingRef = useRef(false);
  const coordsRef = useRef(coords);

  useEffect(() => {
    formDataRef.current = formData;
  }, [formData]);

  useEffect(() => {
    coordsRef.current = coords;
    if (coords[0] !== 0 || coords[1] !== 0) sessionStorage.setItem("providerRegCoords", JSON.stringify(coords));
  }, [coords]);

  const [referredByName, setReferredByName] = useState("");
  const [verifyingReferral, setVerifyingReferral] = useState(false);

  useEffect(() => {
    const verifyCode = async () => {
      if (formData.referredBy && formData.referredBy.length >= 5) {
        setVerifyingReferral(true);
        try {
          const { data } = await API.get(`/public/verify-referral/${formData.referredBy}`);
          setReferredByName(data.name);
        } catch (err) {
          setReferredByName("");
        } finally {
          setVerifyingReferral(false);
        }
      } else {
        setReferredByName("");
      }
    };

    const timer = setTimeout(verifyCode, 600);
    return () => clearTimeout(timer);
  }, [formData.referredBy]);

  const [generatedCode, setGeneratedCode] = useState("");
  const [cardConfig, setCardConfig] = useState({ enabled: true, price: 99, freeServices: 0 });

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const { data } = await API.get("/public/config");
        setCardConfig({
          enabled: data.registrationEnabled !== undefined ? data.registrationEnabled : true,
          price: data.registrationPrice || 99,
          freeServices: Number(data.freeServices) || 0
        });
      } catch (err) {
        console.error("Failed to fetch register config:", err);
      }
    };
    fetchConfig();
  }, []);

  useEffect(() => {
    loadRazorpay(); // ready by step 9; asked for again there if it failed
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    setFetchingCats(true);
    try {
      const { data } = await API.get("/provider/categories?providerType=partner");
      setCategories(data);
    } catch (err) {
      console.error("Failed to fetch categories:", err);
    } finally {
      setFetchingCats(false);
    }
  };

  // From Auto-locate, the search box or the map pin.
  const handlePlace = ({ coords: at, address, city, state, pincode }) => {
    setCoords(at);
    if (address) setFormData(prev => ({ ...prev, address, city, state, pincode }));
  };

  const handleFileUpload = async (e, type) => {
    const file = e.target.files[0];
    if (!file) return;
    const upData = new FormData();
    upData.append("image", file);
    setUploadingDoc(type);
    try {
      const { data } = await API.post("/upload", upData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      setFormData(prev => ({ ...prev, [type]: data.url }));
      toast({ title: "Photo Uploaded" });
    } catch (err) {
      const msg = err.response?.data?.message || "Upload Failed";
      toast({ title: msg, variant: "destructive" });
    } finally {
      setUploadingDoc(null);
    }
  };

  // Identity photo: the camera, with a file picker when it can't be used.
  const [selfiePreview, setSelfiePreview] = useState("");
  const { videoRef, isCameraOpen, cameraReady, startCamera, stopCamera, takePhoto } = useSelfieCamera({
    onUnavailable: (reason) => {
      toast({ title: "Camera not available", description: `${reason} Choose a photo from your device instead.`, variant: "destructive" });
      document.getElementById("fallback-file-input")?.click();
    },
  });

  const capturePhoto = async () => {
    const file = await takePhoto();
    if (!file) {
      toast({ title: "Photo not captured", description: "Wait until your face shows on screen, then tap again.", variant: "destructive" });
      return;
    }
    uploadSelfie(file);
  };

  const uploadSelfie = async (file) => {
    const upData = new FormData();
    upData.append("image", file);
    const localUrl = URL.createObjectURL(file);
    setSelfiePreview(localUrl);
    setUploadingDoc('profileImage');
    try {
      const { data } = await API.post("/upload", upData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      setFormData(prev => ({ ...prev, profileImage: data.url }));
      toast({ title: "Photo Captured & Uploaded" });
    } catch {
      setSelfiePreview("");
      toast({ title: "Upload Failed", variant: "destructive" });
    } finally {
      setUploadingDoc(null);
    }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    const phoneValidation = validatePhone(formData.mobile);
    if (!phoneValidation.isValid) {
      toast({ title: "Invalid Number", description: phoneValidation.message, variant: "destructive" });
      return;
    }
    setIsLoading(true);
    try {
      const { data: existData } = await API.post("/provider/check-existence", { mobile: formData.mobile });
      if (existData.exists) {
        toast({ title: "Already Registered", description: existData.message || "Use another number or login.", variant: "destructive" });
        setIsLoading(false);
        return;
      }

      const { data } = await API.post("/auth/send-otp", { mobile: formData.mobile });
      if (data.success) {
        setOtpSent(true);
        setOtpTimer(30);
        toast({ title: "OTP Sent", description: "Identity verification code sent." });
      }
    } catch (err) {
      toast({ title: "Failed to send OTP", description: err.response?.data?.message || "Error", variant: "destructive" });
    }
    finally { setIsLoading(false); }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!formData.otp) return;

    setIsLoading(true);
    try {
      const { data } = await API.post("/auth/verify-otp", {
        mobile: formData.mobile,
        otp: formData.otp
      });

      if (data.success) {
        setStep(2);
        toast({ title: "Mobile Verified", description: "You can now continue with your details." });
      }
    } catch (err) {
      toast({ title: "Invalid OTP", description: err.response?.data?.message || "Please enter the correct verification code.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const currentCategory = categories.find(c => c._id === formData.vendorType);
  const isBusiness = formData.type === "business";
  const currentModel = formData.type
    ? partnerModelsFor(formData.type).find(m => m.id === formData.businessType)
    : null;
  // Only the categories admin put under the chosen card (untagged ones show
  // under every card).
  const visibleCategories = categories.filter(c => categoryFitsModel(c, formData.businessType));

  // Switching account type keeps the chosen card only if that type offers it;
  // an individual has no business name or GST.
  const chooseAccountType = (type) => {
    setFormData(prev => {
      const keepModel = !!prev.businessType && isModelFor(prev.businessType, type);
      return {
        ...prev,
        type,
        ...(keepModel ? {} : { businessType: "", vendorType: "", subServices: [] }),
        ...(type === "individual" ? { shopName: "", gst: "" } : {}),
      };
    });
    if (type === "individual") setVerificationStatus(prev => ({ ...prev, gst: false }));
  };

  // A different card means a different set of categories, so the category
  // and services picked under the old one are cleared.
  const chooseModel = (modelId) => {
    setFormData(prev => prev.businessType === modelId
      ? prev
      : { ...prev, businessType: modelId, vendorType: "", subServices: [] });
    setStep(3);
  };
  const partnerVisibleServices = (currentCategory?.services || []).filter(
    s => !s.visibleTo || s.visibleTo === 'both' || s.visibleTo === 'partner'
  );

  const toggleSubService = (service) => {
    setFormData(prev => ({
      ...prev,
      subServices: prev.subServices.includes(service)
        ? prev.subServices.filter(s => s !== service)
        : [...prev.subServices, service]
    }));
  };

  const handleSendEmailOtp = async () => {
    if (!formData.email || !validateEmail(formData.email)) {
      return toast({ title: "Invalid Email", description: "Please enter a valid email.", variant: "destructive" });
    }
    setVerifying(prev => ({ ...prev, email: true }));
    try {
      const { data } = await API.post("/auth/send-email-otp", { email: formData.email });
      if (data.success) {
        toast({ title: "OTP Sent", description: "Email OTP sent successfully." });
        setShowEmailOtpField(true);
      }
    } catch (err) {
      toast({ title: "Error", description: err.response?.data?.message || "Failed to send OTP", variant: "destructive" });
    } finally {
      setVerifying(prev => ({ ...prev, email: false }));
    }
  };

  const handleVerifyEmailOtp = async () => {
    if (!emailOtp || emailOtp.length !== 6) {
      return toast({ title: "Invalid OTP", description: "Please enter a 6-digit OTP.", variant: "destructive" });
    }
    setVerifying(prev => ({ ...prev, email: true }));
    try {
      const { data } = await API.post("/auth/verify-email-otp", { email: formData.email, otp: emailOtp });
      if (data.success) {
        toast({ title: "Verified", description: "Email verified successfully." });
        setVerificationStatus(prev => ({ ...prev, email: true }));
        setShowEmailOtpField(false);
      }
    } catch (err) {
      toast({ title: "Error", description: err.response?.data?.message || "Invalid OTP", variant: "destructive" });
    } finally {
      setVerifying(prev => ({ ...prev, email: false }));
    }
  };

  // The verification service could not answer: the person goes on, and an admin
  // checks the document by hand before approving.
  const markManual = (kind, message) => {
    setVerificationStatus(prev => ({ ...prev, [kind]: "manual" }));
    toast({ title: "We will check this", description: message });
  };

  const handleVerifyPAN = async () => {
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(formData.kycPanNumber)) {
      return toast({ title: "Invalid PAN", description: "Please enter a valid PAN number format.", variant: "destructive" });
    }
    setVerifying(prev => ({ ...prev, pan: true }));
    try {
      const { data } = await API.post("/verify/pan", { pan: formData.kycPanNumber });
      if (data.status === "VERIFIED" || data.success) {
        setVerificationStatus(prev => ({ ...prev, pan: true }));
        if (data.data && data.data.name && !formData.ownerName) {
           setFormData(prev => ({ ...prev, ownerName: data.data.name }));
        }
        toast({ title: "PAN Verified", description: "PAN verified successfully." });
      } else if (data.manualReview) {
        markManual("pan", data.message);
      } else {
        toast({ title: "Verification Failed", description: "PAN verification failed.", variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Verification Error", description: err.response?.data?.message || err.message, variant: "destructive" });
    } finally {
      setVerifying(prev => ({ ...prev, pan: false }));
    }
  };

  const handleVerifyGST = async () => {
    const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
    if (!formData.gst || !gstRegex.test(formData.gst)) {
      return toast({ title: "Invalid GST", description: "Please enter a valid 15-character GST number (e.g., 22AAAAA0000A1Z5).", variant: "destructive" });
    }
    setVerifying(prev => ({ ...prev, gst: true }));
    try {
      const { data } = await API.post("/verify/gst", { gstNumber: formData.gst });
      if (data?.status === "VERIFIED" || data?.success) {
        setVerificationStatus(prev => ({ ...prev, gst: true }));
        if (data?.data?.businessName && !formData.shopName) {
           setFormData(prev => ({ ...prev, shopName: data.data.businessName }));
        }
        toast({ title: "GST Verified", description: "GST details fetched successfully." });
      } else if (data.manualReview) {
        markManual("gst", data.message);
      } else {
        toast({ title: "Verification Failed", description: "GST verification failed.", variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Verification Error", description: err.response?.data?.message || err.message, variant: "destructive" });
    } finally {
      setVerifying(prev => ({ ...prev, gst: false }));
    }
  };

  // The bank rules, checked by both Verify Account and Save & Continue, with
  // each problem shown under its own field instead of in a toast. 9-18
  // digits, as Profile and Wallet accept: Indian account numbers vary in
  // length, and 11-17 here turned real 9, 10 and 18 digit accounts away.
  const validateBankFields = () => {
    const { accountNumber, ifscCode, bankName, accountHolderName } = formData.bankDetails;
    const errors = {};
    const holder = sanitizeName(accountHolderName || "");
    const nameCheck = validateName(holder);
    if (!holder) errors.accountHolderName = "Enter the name on the bank account.";
    else if (!nameCheck.isValid) errors.accountHolderName = nameCheck.message;
    else if (holder.length < 3) errors.accountHolderName = "Name must be at least 3 characters.";
    if (!accountNumber) errors.accountNumber = "Enter the account number.";
    else if (!/^\d{9,18}$/.test(accountNumber)) errors.accountNumber = "Account number must be 9 to 18 digits.";
    if (!ifscCode) errors.ifscCode = "Enter the IFSC code.";
    else if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode)) errors.ifscCode = "IFSC has 11 characters, e.g. SBIN0001234.";
    if (!String(bankName || "").trim()) errors.bankName = "Enter the bank name.";
    setBankErrors(errors);
    return { ok: Object.keys(errors).length === 0, holder };
  };

  const setBankField = (field, value) => {
    setFormData(prev => ({ ...prev, bankDetails: { ...prev.bankDetails, [field]: value } }));
    setBankErrors(prev => ({ ...prev, [field]: undefined, form: undefined }));
  };

  // Skip for Now: carry on without bank details. Anything typed but not
  // verified is dropped, so nothing half-entered is saved and bank details
  // stay "not added" until the partner adds them from Profile or Wallet.
  const handleSkipBank = async () => {
    if (isLoading) return;
    setBankErrors({});
    if (!verificationStatus.bank) {
      const emptyBank = { accountNumber: "", ifscCode: "", bankName: "", accountHolderName: "" };
      formDataRef.current = { ...formDataRef.current, bankDetails: emptyBank };
      setFormData(prev => ({ ...prev, bankDetails: emptyBank }));
    }
    if (!cardConfig.enabled) await finalizeSignupDirectly();
    else setStep(9);
  };

  const handleVerifyBank = async () => {
    const { accountNumber, ifscCode } = formData.bankDetails;
    const { ok, holder: sanitizedHolderName } = validateBankFields();
    if (!ok) return;
    setFormData(prev => ({
      ...prev,
      bankDetails: { ...prev.bankDetails, accountHolderName: sanitizedHolderName }
    }));

    setVerifying(prev => ({ ...prev, bank: true }));
    try {
      const { data } = await API.post("/verify/bank", { 
        accountNumber, 
        ifscCode, 
        beneficiaryName: sanitizedHolderName 
      });
      if (data.status === "VERIFIED" || data.success) {
        setVerificationStatus(prev => ({ ...prev, bank: true }));
        toast({ title: "Bank Verified", description: "Penny drop successful." });
      } else {
        setBankErrors(prev => ({ ...prev, form: "We couldn't verify this account. Check the details and try again." }));
      }
    } catch (err) {
      setBankErrors(prev => ({ ...prev, form: err.response?.data?.message || "Bank verification failed. Please try again." }));
    } finally {
      setVerifying(prev => ({ ...prev, bank: false }));
    }
  };

  const handleInitiateOKYC = async () => {
    if (!formData.kycAadhaar || formData.kycAadhaar.length !== 12) {
      return toast({ title: "Invalid Aadhaar", description: "Please enter your 12-digit Aadhaar number first.", variant: "destructive" });
    }
    
    setVerifying(prev => ({ ...prev, aadhaar: true }));
    try {
      const { data } = await API.post("/verify/okyc/initiate", { 
        aadhaarNumber: formData.kycAadhaar
      });
      
      if (data.success || data.status === "OTP_SENT") {
        const sid = data.data?.sessionId || data.sessionId;
        if (sid) {
           setAadhaarSessionId(sid);
           toast({ title: "OTP Sent", description: data.data?.message || "Aadhaar OTP sent successfully." });
        } else {
           toast({ title: "Error", description: "Session ID not received from provider.", variant: "destructive" });
        }
      } else if (data.manualReview) {
        markManual("aadhaar", data.message);
      } else {
        toast({ title: "Failed", description: data.message || "Failed to initiate Aadhaar OKYC.", variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Error", description: err.response?.data?.message || err.message, variant: "destructive" });
    } finally {
      setVerifying(prev => ({ ...prev, aadhaar: false }));
    }
  };

  const handleVerifyOKYC = async () => {
    if (!aadhaarOtp || aadhaarOtp.length < 6) {
      return toast({ title: "Invalid OTP", description: "Please enter a valid OTP.", variant: "destructive" });
    }
    
    setVerifying(prev => ({ ...prev, aadhaar: true }));
    try {
      const { data } = await API.post("/verify/okyc/verify", { 
        sessionId: aadhaarSessionId,
        otp: aadhaarOtp,
        aadhaarNumber: formData.kycAadhaar
      });
      
      if (data.success || data.status === "VERIFIED") {
        setVerificationStatus(prev => ({ ...prev, aadhaar: true }));
        setAadhaarSessionId("");
        setAadhaarOtp("");
        toast({ title: "Aadhaar Verified", description: "Aadhaar verified successfully." });
      } else if (data.manualReview) {
        setAadhaarSessionId("");
        setAadhaarOtp("");
        markManual("aadhaar", data.message);
      } else {
        toast({ title: "Failed", description: data.message || "Failed to verify Aadhaar OTP.", variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Error", description: err.response?.data?.message || err.message, variant: "destructive" });
    } finally {
      setVerifying(prev => ({ ...prev, aadhaar: false }));
    }
  };

  // After the final submit: success shows the partner code; a number that
  // belongs to someone else's account is sent to log in.
  const handleSignupResult = (signupRes, paid = false) => {
    if (signupRes.success) {
      setGeneratedCode(signupRes.data.vendorCode);
      setStep(10);
      return;
    }
    if (signupRes.code === "MOBILE_REGISTERED") {
      toast({ title: "Already registered", description: "This mobile number already has a partner account. Please log in.", variant: "destructive" });
      ["providerRegStep", "providerRegData", "providerRegStatus"].forEach(k => sessionStorage.removeItem(k));
      navigate("/provider/login");
      return;
    }
    toast({
      title: "Signup Failed",
      description: paid ? `${String(signupRes.error).replace(/\.$/, "")}. Your payment is safe: fix this and tap the button again, you won't be charged twice.` : signupRes.error,
      variant: "destructive"
    });
  };

  const handleSignupComplete = async (response) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    try {
      setIsLoading(true);
      const { data: verifyRes } = await API.post("/payment/verify", response);
      if (verifyRes.success) {
        const signupRes = await signup(signupPayload(formDataRef.current, coordsRef.current), 'provider');
        handleSignupResult(signupRes, true);
      } else {
        toast({ title: "Payment Failed", description: "Verification mismatch.", variant: "destructive" });
      }
    } catch (err) {
      toast({
        title: "Payment not confirmed yet",
        description: `${(err.response?.data?.message || "The connection dropped").replace(/\.$/, "")}. If money was taken, tap the button again: you won't be charged twice.`,
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
      submittingRef.current = false;
    }
  };

  const finalizeSignupDirectly = async (paid = false) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsLoading(true);
    try {
      const signupRes = await signup(signupPayload(formDataRef.current, coordsRef.current), 'provider');
      handleSignupResult(signupRes, paid);
    } catch (err) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
      submittingRef.current = false;
    }
  };

  // Save & Continue: only complete, valid and verified bank details go on.
  const handleBankSubmit = async (e) => {
    e.preventDefault();
    if (isLoading) return;
    const { ok, holder } = validateBankFields();
    if (!ok) return;
    setFormData(prev => ({
      ...prev,
      bankDetails: { ...prev.bankDetails, accountHolderName: holder }
    }));

    if (!verificationStatus.bank) {
      setBankErrors({ form: "Tap Verify Account to confirm these details, or Skip for Now." });
      return;
    }

    if (!cardConfig.enabled) {
      await finalizeSignupDirectly();
    } else {
      setStep(9);
    }
  };

  const handlePayment = async (e) => {
    e.preventDefault();
    if (isLoading) return;

    // Last minute validation
    if (!formData.city || !formData.state || !formData.address) {
      toast({ title: "Details Missing", description: "Please go back and fill your address details.", variant: "destructive" });
      setStep(5);
      return;
    }

    setIsLoading(true);
    try {
      const { data: order } = await API.post("/payment/order", { purpose: "registration", mobile: formData.mobile, amount: cardConfig.price });
      // The fee is off, or this number paid it before and signup did not finish.
      if (order.notRequired || order.alreadyPaid) {
        await finalizeSignupDirectly(!!order.alreadyPaid);
        return;
      }
      if (!await loadRazorpay()) {
        toast({ title: "Payment page did not open", description: "Check your internet and tap again. No money was taken.", variant: "destructive" });
        setIsLoading(false);
        return;
      }
      const options = {
        key: order.key || import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: order.amount,
        currency: order.currency,
        name: "RozSewa",
        order_id: order.id,
        handler: handleSignupComplete,
        prefill: { contact: formData.mobile },
        theme: { color: "#2563eb" },
        modal: { ondismiss: () => setIsLoading(false) }
      };
      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err) {
      if (err.response?.data?.code === "MOBILE_REGISTERED") {
        handleSignupResult({ success: false, code: "MOBILE_REGISTERED" });
      } else {
        toast({ title: "Payment could not start", description: err.response?.data?.message || "Check your internet and try again. No money was taken.", variant: "destructive" });
      }
      setIsLoading(false);
    }
  };

  const stepTitles = [
    "Verify Mobile", "Account Type", "Select Industry", "Add Services",
    "Your Profile", "Identity Photo", "Referral", "Bank Details", "Pro Account", "Success"
  ];

  return (
    <div className="flex min-h-[100dvh] flex-col items-center bg-gradient-to-b from-blue-50 via-white to-white relative overflow-y-auto overflow-x-hidden px-4 py-8 md:py-12">
      {/* Decorative Accents */}
      <div className="absolute top-0 right-0 w-[50%] h-[50%] bg-blue-100/30 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[50%] h-[50%] bg-blue-100/30 rounded-full blur-[120px] pointer-events-none" />

      <div className="w-full max-w-xl space-y-6 my-8 md:my-auto">
        <div className="text-center space-y-4">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="mx-auto flex h-20 w-40 items-center justify-center rounded-2xl bg-white p-3 shadow-sm border border-slate-50"
          >
            <img
              src={logoImg}
              alt="RozSewa Logo"
              className="h-full w-full object-contain"
            />
          </motion.div>

          <div className="space-y-1">
            <h2 className="text-3xl font-bold tracking-tight text-slate-900">{stepTitles[step - 1]}</h2>
            <div className="flex items-center justify-center gap-2">
              <span className="text-[11px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                {step < 10 ? `Step ${step} of 9` : 'Completed'}
              </span>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="max-w-[240px] mx-auto h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${(step / 10) * 100}%` }}
              className="h-full bg-blue-500 rounded-full"
            />
          </div>
        </div>

        <motion.div
          layout
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="relative rounded-2xl border border-slate-100 bg-white p-6 md:p-8 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.05)] overflow-hidden"
        >
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="s1"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="space-y-2">
                  <h3 className="text-lg font-semibold text-slate-800">Verify your mobile</h3>
                  <p className="text-sm text-slate-500">We will send a code to confirm your registration.</p>
                </div>

                <form onSubmit={handleSendOtp} className="space-y-6">
                  <div className="space-y-3">
                    <label className="text-[13px] font-medium text-slate-700">Mobile Number</label>
                    <div className="relative group">
                      <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-500 transition-colors">
                        <Smartphone className="h-5 w-5" />
                      </div>
                      <input
                        type="tel"
                        required
                        value={formData.mobile}
                        onChange={e => setFormData({ ...formData, mobile: sanitizePhone(e.target.value) })}
                        maxLength="10"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-4 font-semibold text-base text-slate-900 focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/5 transition-all outline-none placeholder:text-slate-300"
                        placeholder="00000 00000"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading || otpSent}
                    className="w-full group mt-4 h-12 rounded-lg bg-blue-600 text-white font-bold transition-all hover:bg-blue-700 active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-3 overflow-hidden relative"
                  >
                    <AnimatePresence mode="wait">
                      {(isLoading && !otpSent) ? (
                        <motion.div key="loader" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                          <Loader2 className="h-5 w-5 animate-spin" />
                        </motion.div>
                      ) : (
                        <motion.div key="text" className="flex items-center gap-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                          <span>{otpSent ? "Code Sent" : "Send Code"}</span>
                          {!otpSent && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </button>
                </form>

                {otpSent && (
                  <motion.form
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    onSubmit={handleVerifyOtp}
                    className="space-y-6 pt-8 border-t border-slate-100"
                  >
                    <div className="space-y-3">
                      <label className="text-xs font-bold text-slate-700 text-center block">Authentication Code</label>
                      <input
                        type="password"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete="one-time-code"
                        required
                        value={formData.otp}
                        onChange={e => setFormData({ ...formData, otp: e.target.value.replace(/\D/g, '') })}
                        maxLength="6"
                        className="w-full text-center rounded-lg border border-blue-500 bg-white py-2.5 text-xl font-bold text-slate-900 focus:ring-4 focus:ring-blue-500/5 outline-none transition-all placeholder:text-slate-200"
                        placeholder="••••••"
                      />
                      <div className="flex justify-between items-center px-1">
                        <span className="text-[12.5px] text-slate-500">Code works for 5 minutes</span>
                        {otpTimer > 0 ? (
                          <span className="text-[11px] font-bold text-slate-400">Resend in {otpTimer}s</span>
                        ) : (
                          <button
                            type="button"
                            onClick={handleSendOtp}
                            disabled={isLoading}
                            className="text-[11px] font-bold text-blue-600 hover:text-blue-700 hover:underline transition-colors disabled:opacity-50"
                          >
                            Resend Code
                          </button>
                        )}
                      </div>
                    </div>
                    <button type="submit" disabled={isLoading} className="w-full h-12 rounded-lg border border-blue-600 text-blue-600 font-semibold hover:bg-blue-50 transition-all active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2">
                      {(isLoading && otpSent) ? <Loader2 className="h-5 w-5 animate-spin" /> : <Lock className="h-5 w-5" />}
                      {(isLoading && otpSent) ? "Verifying..." : "Verify Security Code"}
                    </button>
                  </motion.form>
                )}
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="s2"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="space-y-2">
                  <h3 className="text-lg font-semibold text-slate-800">How do you work?</h3>
                  <p className="text-sm text-slate-500">Choose your account type, then what you do.</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {ACCOUNT_TYPES.map(t => {
                    const Icon = LucideIcons[t.icon] || LucideIcons.User;
                    const active = formData.type === t.id;
                    return (
                      <button
                        type="button"
                        key={t.id}
                        aria-pressed={active}
                        onClick={() => chooseAccountType(t.id)}
                        className={`flex flex-col items-start gap-3 p-4 rounded-2xl border-2 text-left transition-all ${active
                          ? "border-blue-600 bg-blue-50/60"
                          : "border-slate-100 bg-slate-50/40 hover:border-emerald-200 hover:bg-white"}`}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className={`h-10 w-10 rounded-xl flex items-center justify-center transition-all ${active ? "bg-blue-600 text-white" : "bg-white text-slate-400 border border-slate-100"}`}>
                            <Icon className="h-5 w-5" />
                          </span>
                          <span className={`h-5 w-5 rounded-full border-2 flex items-center justify-center transition-all ${active ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200"}`}>
                            {active && <CheckCircle className="h-3 w-3" />}
                          </span>
                        </div>
                        <div>
                          <p className={`text-sm font-bold tracking-tight ${active ? "text-blue-900" : "text-slate-800"}`}>{t.label}</p>
                          <p className="text-[12.5px] leading-snug text-slate-500 mt-0.5">{t.description}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {formData.type ? (
                  <div className="space-y-3">
                    <p className="text-[11px] font-bold text-blue-600">
                      {isBusiness ? "What does your business do?" : "What do you do?"}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {partnerModelsFor(formData.type).map(m => {
                        const Icon = LucideIcons[m.icon] || LucideIcons.Layers;
                        const picked = formData.businessType === m.id;
                        return (
                          <button
                            type="button"
                            key={m.id}
                            onClick={() => chooseModel(m.id)}
                            className={`flex items-center gap-4 p-4 rounded-2xl border transition-all text-left group ${picked
                              ? "border-blue-500 bg-blue-50/50"
                              : "border-slate-100 bg-slate-50/30 hover:bg-white hover:border-blue-500 hover:shadow-md hover:shadow-blue-500/5"}`}
                          >
                            <div className={`h-12 w-12 shrink-0 border rounded-xl flex items-center justify-center transition-all shadow-sm ${picked ? "bg-blue-600 text-white border-blue-600" : "bg-white border-slate-100 text-slate-400 group-hover:text-blue-600 group-hover:bg-blue-50 group-hover:border-blue-100"}`}>
                              <Icon className="h-6 w-6" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-bold text-slate-800 tracking-tight">{m.label}</p>
                              <p className="text-[12.5px] text-slate-500 mt-0.5 leading-snug">{m.description}</p>
                            </div>
                            <ChevronRight className={`h-4 w-4 shrink-0 transition-colors ${picked ? "text-blue-500" : "text-slate-300 group-hover:text-blue-500"}`} />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs font-medium text-slate-400">
                    Pick Individual or Business to see the options for you.
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setOtpSent(false);
                    setFormData({ ...formData, otp: "" });
                  }}
                  className="w-full py-4 text-xs font-bold text-slate-400 hover:text-slate-600 transition-colors"
                >
                  Back to Identification
                </button>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="s3"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => setStep(2)} className="p-3 bg-slate-50 border border-slate-100 rounded-lg hover:bg-white hover:border-blue-500 transition-all text-slate-500">
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="space-y-0.5">
                    <h3 className="text-lg font-semibold text-slate-800 tracking-tight">Select Industry</h3>
                    <p className="text-[11px] font-bold text-blue-600">
                      {isBusiness ? "Business" : "Individual"}{currentModel ? ` · ${currentModel.label}` : ""}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 gap-3 max-h-[480px] overflow-y-auto pr-2 custom-scrollbar pb-4">
                  {fetchingCats ? (
                    <div className="col-span-full py-20 flex flex-col items-center justify-center space-y-3">
                      <Loader2 className="h-8 w-8 animate-spin text-blue-500 opacity-20" />
                      <p className="text-xs font-bold text-slate-400 animate-pulse">Synchronizing Markets...</p>
                    </div>
                  ) : visibleCategories.length === 0 ? (
                    <div className="col-span-full py-14 flex flex-col items-center justify-center text-center space-y-3">
                      <Layers className="h-8 w-8 text-slate-200" />
                      <p className="text-sm font-medium text-slate-500">No categories are open for {currentModel?.label || "this option"} yet.</p>
                      <button type="button" onClick={() => setStep(2)} className="text-xs font-bold text-blue-600 hover:underline">Choose another option</button>
                    </div>
                  ) : visibleCategories.map(c => (
                    <button
                      key={c._id}
                      onClick={() => { 
                        if (!c.isComingSoon) {
                          setFormData({ ...formData, vendorType: c._id, subServices: [] }); 
                          setStep(4); 
                        }
                      }}
                      className={`flex flex-col items-center p-4 rounded-2xl border transition-all group relative overflow-hidden h-full ${c.isComingSoon ? 'border-slate-100 bg-slate-50 cursor-not-allowed opacity-60 grayscale' : 'border-slate-100 bg-slate-50/50 hover:bg-white hover:border-blue-500 hover:shadow-md hover:shadow-blue-500/5'}`}
                    >
                      {c.isComingSoon && (
                        <div className="absolute top-2 right-2 bg-red-100 text-red-600 text-[10.5px] font-semibold px-2 py-0.5 rounded-full z-10">
                          Soon
                        </div>
                      )}
                      <div className={`h-12 w-12 bg-white border border-slate-100 rounded-xl flex items-center justify-center mb-3 text-blue-600 shadow-sm relative overflow-hidden transition-transform ${!c.isComingSoon ? 'group-hover:scale-110' : ''}`}>
                        {c.image ? (
                          <img src={c.image} alt={c.name} className="h-full w-full object-cover" />
                        ) : (
                          (() => {
                            const Icon = LucideIcons[c.icon] || LucideIcons.Layers;
                            return <Icon className="h-6 w-6" />;
                          })()
                        )}
                        {!c.isComingSoon && <div className="absolute inset-0 bg-blue-500/0 group-hover:bg-blue-500/5 transition-colors" />}
                      </div>
                      <span className={`text-[11px] font-bold text-center leading-tight tracking-tight px-1 line-clamp-2 ${c.isComingSoon ? 'text-slate-400' : 'text-slate-600 group-hover:text-slate-900'}`}>{c.name}</span>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {step === 4 && (
              <motion.div
                key="s4"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="flex items-center gap-3">
                  <button onClick={() => setStep(3)} className="p-3 bg-slate-50 border border-slate-100 rounded-lg hover:bg-white hover:border-blue-500 transition-all text-slate-500">
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="space-y-0.5">
                    <h3 className="text-lg font-semibold text-slate-800 tracking-tight">Add Services</h3>
                    <p className="text-[11px] font-bold text-blue-600">{currentCategory?.name}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                  {groupBySubcategory(partnerVisibleServices).map(group => (
                    <div key={group.key} className="grid grid-cols-1 gap-3">
                    <SubcategoryHeading group={group} className="pt-1" />
                    {group.items.map(s => (
                    <button
                      key={s.name}
                      onClick={() => toggleSubService(s.name)}
                      className={`flex items-center justify-between p-4 rounded-2xl border-2 transition-all group ${formData.subServices.includes(s.name)
                        ? 'border-blue-500 bg-blue-50/50 shadow-inner'
                        : 'border-slate-100 bg-slate-50/30 hover:border-blue-200 hover:bg-white'
                        }`}
                    >
                      <div className="flex flex-col items-start space-y-1">
                        <span className={`text-[13px] font-bold tracking-tight ${formData.subServices.includes(s.name) ? 'text-blue-900' : 'text-slate-800'}`}>
                          {s.name}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold text-blue-600 bg-blue-500/10 px-2 py-0.5 rounded-full">
                            Starting ₹{s.basePrice}
                          </span>
                        </div>
                      </div>
                      <div className={`h-8 w-8 rounded-xl flex items-center justify-center transition-all shadow-sm ${formData.subServices.includes(s.name)
                        ? 'bg-blue-600 text-white scale-110'
                        : 'bg-white text-slate-300'
                        }`}>
                        {formData.subServices.includes(s.name) ? <CheckCircle className="h-5 w-5" /> : <div className="h-1.5 w-1.5 rounded-full bg-slate-200" />}
                      </div>
                    </button>
                    ))}
                    </div>
                  ))}
                  {partnerVisibleServices.length === 0 && (
                    <div className="py-20 text-center space-y-4">
                      <div className="p-4 bg-slate-50 border border-slate-100 rounded-2xl inline-block">
                        <Star className="h-8 w-8 text-slate-200" />
                      </div>
                      <p className="text-sm font-medium text-slate-400">No services listed for this category yet. You can add your own services after registration.</p>
                    </div>
                  )}
                </div>

                <div className="pt-4">
                  <button
                    onClick={() => setStep(5)}
                    disabled={partnerVisibleServices.length > 0 && formData.subServices.length === 0}
                    className="w-full h-12 rounded-lg bg-blue-600 text-white font-bold transition-all hover:bg-blue-700 active:scale-[0.98] disabled:opacity-20 flex items-center justify-center gap-3 shadow-sm"
                  >
                    Continue to Profile
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  {partnerVisibleServices.length > 0 && (
                    <p className="text-center text-[11px] font-medium text-slate-400 mt-4">Select at least one expertise</p>
                  )}
                </div>
              </motion.div>
            )}

            {step === 5 && (
              <motion.form
                key="s5"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                onSubmit={e => {
                  e.preventDefault();
                  const sanitizedOwnerName = sanitizeName(formData.ownerName);
                  const nameValidation = validateName(sanitizedOwnerName);
                  if (!nameValidation.isValid) return toast({ title: "Invalid Name", description: nameValidation.message, variant: "destructive" });
                  if (sanitizedOwnerName.length < 3) return toast({ title: "Invalid Name", description: "Owner name must be at least 3 characters long.", variant: "destructive" });
                  setFormData(prev => ({
                    ...prev,
                    ownerName: sanitizedOwnerName,
                    // An individual is listed under their own name.
                    ...(isBusiness ? {} : { shopName: sanitizedOwnerName, gst: "" }),
                  }));

                  if (!/^\d{6}$/.test(formData.pincode || "")) return toast({ title: "PIN Code Required", description: "Tap Auto-Locate or enter your 6-digit PIN code.", variant: "destructive" });
                  if (formData.email && !validateEmail(formData.email)) return toast({ title: "Invalid Email", description: "Please enter a valid email address.", variant: "destructive" });
                  if (isBusiness && formData.shopName.trim().length < 3) return toast({ title: "Invalid Business Name", description: "Business name must be at least 3 characters long.", variant: "destructive" });
                  if (isBusiness && !/^[a-zA-Z0-9 ]+$/.test(formData.shopName)) return toast({ title: "Invalid Business Name", description: "Business name must contain only letters and numbers.", variant: "destructive" });
                  if (formData.kycAadhaar && !/^\d{12}$/.test(formData.kycAadhaar)) return toast({ title: "Invalid Aadhaar", description: "Aadhaar number must be exactly 12 digits.", variant: "destructive" });
                  if (formData.kycPanNumber && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(formData.kycPanNumber)) return toast({ title: "Invalid PAN", description: "Please enter a valid PAN number format.", variant: "destructive" });
                  if (isBusiness && formData.gst && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(formData.gst) && formData.gst.length !== 15) return toast({ title: "Invalid GST", description: "Please enter a valid 15-character GST number.", variant: "destructive" });
                  if (isBusiness) {
                    if (!/^\d{1,5}$/.test(formData.staffCount || "")) return toast({ title: "Staff count required", description: "Enter how many staff you have. Write 0 if you work alone.", variant: "destructive" });
                    if (!formData.designation) return toast({ title: "Your post is required", description: "Choose your post in the business.", variant: "destructive" });
                    if (formData.udyam && !UDYAM.test(formData.udyam)) return toast({ title: "Invalid Udyam number", description: "It looks like UDYAM-UP-01-0001234. Leave it empty if you don't have one.", variant: "destructive" });
                    if (!formData.shopPhoto) return toast({ title: "Shop photo required", description: "Upload a photo of your shop under Document Evidence.", variant: "destructive" });
                  }
                  if (formData.password.length < 6) return toast({ title: "Weak Password", description: "Password must be at least 6 characters long.", variant: "destructive" });
                  if (formData.password !== formData.confirmPassword) return toast({ title: "Password Mismatch", description: "Passwords do not match.", variant: "destructive" });


                  if (!verificationStatus.aadhaar && !verificationStatus.pan) {
                    return toast({ title: "Verification Required", description: "Please check either your Aadhaar or your PAN.", variant: "destructive" });
                  }

                  let hasPhotos = false;
                  if (verificationStatus.aadhaar && formData.kycAadhaarPhoto && formData.kycAadhaarBackPhoto) {
                      hasPhotos = true;
                  }
                  if (verificationStatus.pan && formData.kycPanPhoto) {
                      hasPhotos = true;
                  }

                  if (hasPhotos) setStep(6);
                  else toast({ title: "Documents Required", description: "Please upload photos of the same card you checked: Aadhaar (front and back) or PAN.", variant: "destructive" });
                }}
                className="space-y-6"
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[10.5px] font-bold text-slate-400 ml-1">{isBusiness ? "Owner Full Name" : "Your Full Name"}</label>
                      <input required value={formData.ownerName} onChange={e => setFormData({ ...formData, ownerName: sanitizeNameOnChange(e.target.value) })} className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white focus:border-blue-500 transition-all outline-none placeholder:text-slate-300" placeholder="e.g. John Doe" />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between ml-1">
                        <label className="text-[10.5px] font-bold text-slate-400">Email Address</label>
                        {formData.email && !verificationStatus.email && validateEmail(formData.email) && (
                          <button type="button" onClick={handleSendEmailOtp} disabled={verifying.email || showEmailOtpField} className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-1 rounded-md hover:bg-blue-100 transition-colors flex items-center gap-1 shadow-sm disabled:opacity-50">
                            {verifying.email ? <Loader2 className="h-3 w-3 animate-spin" /> : "Verify Email"}
                          </button>
                        )}
                        {verificationStatus.email && <span className="text-[10.5px] font-bold text-emerald-500 flex items-center gap-1"><CheckCircle className="h-3 w-3" /> Verified</span>}
                      </div>
                      <input type="email" disabled={verificationStatus.email || showEmailOtpField} value={formData.email} onChange={e => setFormData({ ...formData, email: sanitizeEmail(e.target.value) })} className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white focus:border-blue-500 transition-all outline-none placeholder:text-slate-300 disabled:opacity-70" placeholder="e.g. name@example.com (Optional)" />
                      
                      {showEmailOtpField && !verificationStatus.email && (
                        <div className="space-y-2 mt-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[12.5px] text-slate-500">OTP sent to email.</span>
                            <button type="button" onClick={() => {
                              setShowEmailOtpField(false);
                              setEmailOtp("");
                            }} className="text-[11px] font-bold text-blue-600 hover:text-blue-700 hover:underline transition-colors">
                              Edit Email
                            </button>
                          </div>
                          <div className="flex items-center gap-2">
                            <input type="text" maxLength="6" value={emailOtp} onChange={e => setEmailOtp(e.target.value.replace(/\D/g, ''))} className="w-full rounded-lg border border-slate-200 bg-blue-50/30 p-2.5 font-bold text-sm text-center text-blue-900 focus:bg-white focus:border-blue-500 transition-all outline-none" placeholder="OTP" />
                            <button type="button" onClick={handleVerifyEmailOtp} disabled={verifying.email || emailOtp.length < 6} className="px-4 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-bold shadow-md hover:bg-blue-700 transition-colors disabled:opacity-50">
                              Submit
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    {isBusiness && (
                    <div className="space-y-1.5 md:col-span-2">
                      <label className="text-[10.5px] font-bold text-slate-400 ml-1">Business Name</label>
                      <input required value={formData.shopName} onChange={e => setFormData({ ...formData, shopName: e.target.value.replace(/[^a-zA-Z0-9 ]/g, '') })} className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white focus:border-blue-500 transition-all outline-none placeholder:text-slate-300" placeholder="e.g. Sharma Experts" />
                    </div>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between ml-1">
                        <label className="text-[10.5px] font-bold text-slate-400">Aadhaar</label>
                        {!verificationStatus.aadhaar && (
                          <button type="button" onClick={handleInitiateOKYC} disabled={verifying.aadhaar || formData.kycAadhaar.length !== 12 || aadhaarSessionId !== ""} className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-1 rounded-md hover:bg-blue-100 transition-colors flex items-center gap-1 shadow-sm disabled:opacity-50">
                            {verifying.aadhaar ? <Loader2 className="h-3 w-3 animate-spin" /> : "Send Aadhaar OTP"}
                          </button>
                        )}
                        <KycBadge state={verificationStatus.aadhaar} />
                      </div>
                      <input maxLength="12" disabled={verificationStatus.aadhaar === true || !!aadhaarSessionId} value={formData.kycAadhaar} onChange={e => {
                        setFormData({ ...formData, kycAadhaar: e.target.value.replace(/\D/g, '') });
                        setVerificationStatus(prev => ({ ...prev, aadhaar: false }));
                      }} className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white focus:border-blue-500 transition-all outline-none placeholder:text-slate-300 disabled:opacity-70" placeholder="12-Digit Aadhaar No" />
                      
                      {aadhaarSessionId && !verificationStatus.aadhaar && (
                        <div className="space-y-2 mt-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[12.5px] text-slate-500">Aadhaar locked for verification.</span>
                            <button type="button" onClick={() => {
                              setAadhaarSessionId("");
                              setAadhaarOtp("");
                            }} className="text-[11px] font-bold text-blue-600 hover:text-blue-700 hover:underline transition-colors">
                              Edit Aadhaar Number
                            </button>
                          </div>
                          <div className="flex items-center gap-2">
                            <input type="text" maxLength="6" value={aadhaarOtp} onChange={e => setAadhaarOtp(e.target.value.replace(/\D/g, ''))} className="w-full rounded-lg border border-slate-200 bg-blue-50/30 p-2.5 font-bold text-sm text-center text-blue-900 focus:bg-white focus:border-blue-500 transition-all outline-none" placeholder="OTP" />
                            <button type="button" onClick={handleVerifyOKYC} disabled={verifying.aadhaar || aadhaarOtp.length < 6} className="px-4 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-bold shadow-md hover:bg-blue-700 transition-colors disabled:opacity-50">
                              Submit
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between ml-1">
                        <label className="text-[10.5px] font-bold text-slate-400">PAN Number</label>
                        {!verificationStatus.pan && (
                          <button type="button" onClick={handleVerifyPAN} disabled={verifying.pan || !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(formData.kycPanNumber)} className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-1 rounded-md hover:bg-blue-100 transition-colors flex items-center gap-1 shadow-sm disabled:opacity-50">
                            {verifying.pan ? <Loader2 className="h-3 w-3 animate-spin" /> : "Verify PAN"}
                          </button>
                        )}
                        <KycBadge state={verificationStatus.pan} />
                      </div>
                      <input maxLength="10" disabled={verificationStatus.pan === true} value={formData.kycPanNumber} onChange={e => { setFormData({ ...formData, kycPanNumber: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') }); setVerificationStatus(prev => ({ ...prev, pan: false })); }} className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white focus:border-blue-500 transition-all outline-none uppercase placeholder:text-slate-300 disabled:opacity-70" placeholder="PAN Number" />
                    </div>
                  </div>

                  {isBusiness && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between ml-1">
                        <label className="text-[10.5px] font-bold text-slate-400">GST Number (Opt)</label>
                        {!verificationStatus.gst && formData.gst.length === 15 && (
                          <button type="button" onClick={handleVerifyGST} disabled={verifying.gst} className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-1 rounded-md hover:bg-blue-100 transition-colors flex items-center gap-1 shadow-sm">
                            {verifying.gst ? <Loader2 className="h-3 w-3 animate-spin" /> : "Verify GST"}
                          </button>
                        )}
                        <KycBadge state={verificationStatus.gst} />
                      </div>
                      <input maxLength="15" disabled={verificationStatus.gst === true} value={formData.gst} onChange={e => { setFormData({ ...formData, gst: e.target.value.toUpperCase() }); setVerificationStatus(prev => ({ ...prev, gst: false })); }} className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white focus:border-blue-500 transition-all outline-none uppercase placeholder:text-slate-300 disabled:opacity-70" placeholder="GST" />
                    </div>
                  </div>
                  )}

                  {isBusiness && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3" data-business-fields>
                    <div className="space-y-1.5">
                      <label htmlFor="staffCount" className="text-[10.5px] font-bold text-slate-400 ml-1">How many staff</label>
                      <input id="staffCount" inputMode="numeric" maxLength="5" value={formData.staffCount || ""} onChange={e => setFormData({ ...formData, staffCount: e.target.value.replace(/\D/g, "") })} className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white focus:border-blue-500 transition-all outline-none placeholder:text-slate-300" placeholder="e.g. 5" />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="designation" className="text-[10.5px] font-bold text-slate-400 ml-1">Your post in the business</label>
                      <select id="designation" value={formData.designation || ""} onChange={e => setFormData({ ...formData, designation: e.target.value })} className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white focus:border-blue-500 transition-all outline-none placeholder:text-slate-300">
                        <option value="">Choose</option>
                        {DESIGNATIONS.map(d => <option key={d} value={d}>{d}</option>)}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="udyam" className="text-[10.5px] font-bold text-slate-400 ml-1">Udyam Number (Opt)</label>
                      <input id="udyam" maxLength="19" value={formData.udyam || ""} onChange={e => setFormData({ ...formData, udyam: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "") })} className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white focus:border-blue-500 transition-all outline-none placeholder:text-slate-300" placeholder="UDYAM-UP-01-0001234" />
                    </div>
                  </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/50 cursor-pointer hover:border-blue-500 transition-colors">
                      <input type="checkbox" checked={formData.serviceModes?.includes("home") || false} onChange={e => {
                        const newModes = e.target.checked 
                          ? [...(formData.serviceModes || []), "home"] 
                          : (formData.serviceModes || []).filter(m => m !== "home");
                        setFormData({ ...formData, serviceModes: newModes });
                      }} className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500" />
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-slate-800">Home Service</span>
                        <span className="text-[10.5px] font-medium text-slate-500">I can visit customer's location</span>
                      </div>
                    </label>
                    <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/50 cursor-pointer hover:border-blue-500 transition-colors">
                      <input type="checkbox" checked={formData.serviceModes?.includes("shop") || false} onChange={e => {
                        const newModes = e.target.checked 
                          ? [...(formData.serviceModes || []), "shop"] 
                          : (formData.serviceModes || []).filter(m => m !== "shop");
                        setFormData({ ...formData, serviceModes: newModes });
                      }} className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500" />
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-slate-800">Shop Service</span>
                        <span className="text-[10.5px] font-medium text-slate-500">Customers visit my shop</span>
                      </div>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/50 cursor-pointer hover:border-blue-500 transition-colors">
                      <input type="checkbox" checked={formData.is24x7 || false} onChange={e => setFormData({ ...formData, is24x7: e.target.checked })} className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500" />
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-slate-800">24/7 Services</span>
                        <span className="text-[10.5px] font-medium text-slate-500">I am available round the clock</span>
                      </div>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5 group">
                      <label className="text-[10.5px] font-bold text-slate-400 ml-1">Create Password</label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-300 group-focus-within:text-blue-500 transition-colors" />
                        <input type={showPassword ? "text" : "password"} required maxLength="24" value={formData.password} onChange={e => setFormData({ ...formData, password: e.target.value })} className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-10 font-bold text-sm text-slate-900 focus:bg-white focus:border-blue-500 transition-all outline-none placeholder:text-slate-300" placeholder="Password" />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setShowPassword((prev) => !prev);
                          }}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-blue-600 focus:outline-none z-10 p-2 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5 group">
                      <label className="text-[10.5px] font-bold text-slate-400 ml-1">Confirm Password</label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-300 group-focus-within:text-blue-500 transition-colors" />
                        <input type={showConfirmPassword ? "text" : "password"} required maxLength="24" value={formData.confirmPassword} onChange={e => setFormData({ ...formData, confirmPassword: e.target.value })} className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-10 font-bold text-sm text-slate-900 focus:bg-white focus:border-blue-500 transition-all outline-none placeholder:text-slate-300" placeholder="Confirm Password" />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setShowConfirmPassword((prev) => !prev);
                          }}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-blue-600 focus:outline-none z-10 p-2 cursor-pointer"
                        >
                          {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 space-y-4">
                    <label className="text-[13px] font-medium text-slate-700">Document Evidence</label>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                      {['kycAadhaarPhoto', 'kycAadhaarBackPhoto', 'kycPanPhoto', ...(isBusiness ? ['shopPhoto'] : [])].map(type => (
                        <label key={type} className={`relative group flex flex-col items-center justify-center h-24 rounded-lg border-2 border-dashed transition-all cursor-pointer overflow-hidden ${formData[type] ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:bg-slate-50 hover:border-blue-200'}`}>
                          <input type="file" accept="image/*" className="hidden" onChange={e => handleFileUpload(e, type)} />
                          {formData[type] ? (
                            <img src={formData[type]} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex flex-col items-center space-y-2 text-center p-2">
                              {uploadingDoc === type ? <Loader2 className="h-6 w-6 animate-spin text-blue-500" /> : <Upload className="h-6 w-6 text-slate-300 group-hover:text-blue-500 transition-colors" />}
                              <span className="text-[10.5px] font-bold text-slate-400 group-hover:text-blue-600 transition-colors">
                                {type === 'kycAadhaarPhoto' ? 'Aadh-Front' : type === 'kycAadhaarBackPhoto' ? 'Aadh-Back' : type === 'shopPhoto' ? 'Shop Photo' : 'PAN Card'}
                              </span>
                            </div>
                          )}
                          {formData[type] && uploadingDoc !== type && (
                            <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2">
                              <span className="text-[11px] text-white font-bold">Change Image</span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setFormData(prev => ({ ...prev, [type]: '' }));
                                }}
                                className="px-3 py-1.5 bg-rose-500 hover:bg-rose-600 text-white text-[11px] font-bold rounded-md z-10 shadow-sm transition-colors"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 space-y-4">
                    <div className="flex items-center justify-between px-1">
                      <label className="text-[11px] font-bold text-slate-400">Business Address</label>
                    </div>
                    <AddressLocator coords={coords} onPlace={handlePlace} />

                    <div className="grid grid-cols-2 gap-4">
                      <input
                        type="text"
                        placeholder="State"
                        value={formData.state}
                        onKeyDown={e => { if (!/[a-zA-Z\s]/.test(e.key) && !['Backspace','Delete','ArrowLeft','ArrowRight','Tab'].includes(e.key)) e.preventDefault(); }}
                        onChange={e => { const v = e.target.value.replace(/[^a-zA-Z\s]/g, ''); setFormData(prev => ({ ...prev, state: v })); }}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-xs text-slate-900 placeholder:text-slate-300"
                      />
                      <input
                        type="text"
                        placeholder="City"
                        value={formData.city}
                        onKeyDown={e => { if (!/[a-zA-Z\s]/.test(e.key) && !['Backspace','Delete','ArrowLeft','ArrowRight','Tab'].includes(e.key)) e.preventDefault(); }}
                        onChange={e => { const v = e.target.value.replace(/[^a-zA-Z\s]/g, ''); setFormData(prev => ({ ...prev, city: v })); }}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-xs text-slate-900 placeholder:text-slate-300"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block px-1 text-[11px] font-bold text-slate-400">PIN Code</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="postal-code"
                        maxLength={6}
                        data-pincode
                        placeholder="6-digit PIN code"
                        value={formData.pincode || ""}
                        onChange={e => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setFormData(prev => ({ ...prev, pincode: v })); }}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-xs text-slate-900 placeholder:text-slate-300 placeholder:tracking-normal outline-none focus:bg-white focus:border-blue-500"
                      />
                    </div>
                    <textarea
                      required
                      value={formData.address}
                      onChange={e => setFormData(prev => ({ ...prev, address: e.target.value }))}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-xs text-slate-900 min-h-[80px] outline-none focus:bg-white focus:border-blue-500 transition-all placeholder:text-slate-300"
                      placeholder="Full physical address..."
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <button type="submit" disabled={!!uploadingDoc} className="w-full h-12 rounded-lg bg-blue-600 text-white font-bold transition-all hover:bg-blue-700 active:scale-[0.98] disabled:opacity-50 shadow-sm text-xs">
                    {uploadingDoc ? 'Securing Media...' : 'Finalize Profile'}
                  </button>
                  <button type="button" onClick={() => setStep(4)} className="w-full text-xs font-bold text-slate-400 hover:text-slate-600 transition-colors">Previous Step</button>
                </div>
              </motion.form>
            )}

            {step === 6 && (
              <motion.div
                key="s6"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="text-center space-y-8 py-4"
              >
                <div className="relative mx-auto w-40 h-40">
                  <motion.div
                    initial={{ rotate: 10 }}
                    animate={{ rotate: 0 }}
                    className={`w-full h-full rounded-2xl border-4 border-dashed flex items-center justify-center bg-slate-50 overflow-hidden relative shadow-inner ${formData.profileImage ? 'border-blue-500 bg-white' : 'border-slate-200'}`}
                  >
                    {isCameraOpen ? (
                      <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover -scale-x-100" />
                    ) : (formData.profileImage || selfiePreview) ? (
                      <img src={formData.profileImage || selfiePreview} alt="Your photo" className="w-full h-full object-cover" />
                    ) : (
                      <div className="flex flex-col items-center space-y-3">
                        <User className="h-16 w-16 text-slate-200" />
                        <span className="text-[11px] font-bold text-slate-400">Selfie</span>
                      </div>
                    )}
                  </motion.div>

                  {/* Camera Control Button */}
                  <button
                    type="button"
                    onClick={isCameraOpen ? capturePhoto : startCamera}
                    disabled={uploadingDoc === 'profileImage' || (isCameraOpen && !cameraReady)}
                    className="absolute -bottom-4 -right-4 h-14 w-14 bg-slate-950 rounded-xl flex items-center justify-center text-white cursor-pointer shadow-2xl border-4 border-white transition-all hover:scale-110 active:scale-90 active:rotate-12 group"
                  >
                    {uploadingDoc === 'profileImage' ? <Loader2 className="h-6 w-6 animate-spin" /> : isCameraOpen ? <CheckCircle className="h-6 w-6 text-emerald-400" /> : <Camera className="h-6 w-6 group-hover:text-blue-400 transition-colors" />}
                  </button>

                  {/* Fallback File Input (Hidden) */}
                  <input type="file" accept="image/*" className="hidden" id="fallback-file-input" onChange={e => handleFileUpload(e, 'profileImage')} />

                  {/* Option to cancel camera */}
                  {isCameraOpen && (
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="absolute -top-4 -right-4 h-8 w-8 bg-white border border-slate-200 rounded-full flex items-center justify-center text-slate-400 hover:text-red-500 shadow-lg transition-all"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  <h3 className="text-xl font-bold text-slate-800">Final Verification Photo</h3>
                  <p className="text-xs text-slate-500 max-w-[280px] mx-auto leading-relaxed">Please capture a clear portrait. This helps build trust with your future customers.</p>
                </div>

                <div className="space-y-4 pt-6">
                  <button
                    onClick={() => setStep(7)}
                    disabled={!formData.profileImage}
                    className="w-full h-12 rounded-lg bg-blue-600 text-white font-bold transition-all hover:bg-blue-700 active:scale-[0.98] disabled:opacity-50 shadow-sm text-xs"
                  >
                    Save & Continue
                  </button>
                  <button onClick={() => setStep(5)} className="text-xs font-bold text-slate-400 hover:text-slate-600 transition-colors">Information Review</button>
                </div>
              </motion.div>
            )}

            {step === 7 && (
              <motion.div
                key="s7"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="space-y-2">
                  <h3 className="text-lg font-semibold text-slate-800 tracking-tight">Referral Program</h3>
                  <p className="text-sm text-slate-500">Were you invited by someone or a member of our team?</p>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {[
                    { id: 'individual', label: 'Self Registration', icon: User, tag: 'Direct' },
                    { id: 'vendor_referral', label: 'Local Expert Referral', icon: Store, tag: 'Via Vendor' },
                    { id: 'employee', label: 'Expert Assisted', icon: Briefcase, tag: 'RozSewa Agent' }
                  ].map(type => (
                    <button
                      key={type.id}
                      onClick={() => setFormData({ ...formData, registrationType: type.id, referredBy: "" })}
                      className={`flex items-center gap-4 p-4 rounded-2xl border transition-all text-left group ${formData.registrationType === type.id
                        ? 'border-blue-500 bg-blue-50/50 shadow-sm'
                        : 'border-slate-100 bg-slate-50/30 hover:bg-white hover:border-blue-200'
                        }`}
                    >
                      <div className={`h-10 w-10 rounded-xl flex items-center justify-center transition-all ${formData.registrationType === type.id ? 'bg-blue-600 text-white shadow-sm' : 'bg-white text-slate-300 border border-slate-100'
                        }`}>
                        <type.icon className="h-5 w-5" />
                      </div>
                      <div className="flex-1">
                        <p className={`text-sm font-bold tracking-tight ${formData.registrationType === type.id ? 'text-blue-900' : 'text-slate-700'}`}>{type.label}</p>
                        <p className="text-[11px] font-bold text-slate-400">{type.tag}</p>
                      </div>
                      <div className={`h-5 w-5 rounded-full border-2 flex items-center justify-center transition-all ${formData.registrationType === type.id ? 'border-blue-500 bg-blue-500 text-white' : 'border-slate-200'
                        }`}>
                        {formData.registrationType === type.id && <CheckCircle className="h-3 w-3" />}
                      </div>
                    </button>
                  ))}
                </div>

                <AnimatePresence>
                  {formData.registrationType !== 'individual' && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      className="bg-slate-900 rounded-2xl p-6 text-white space-y-4 shadow-2xl"
                    >
                      <div className="space-y-1">
                        <h4 className="text-sm font-bold text-blue-400">Identification Code</h4>
                        <p className="text-[11px] text-slate-400">Enter the referral or employee ID provided to you.</p>
                      </div>

                      <div className="relative">
                        <input
                          required
                          value={formData.referredBy || ""}
                          onChange={e => setFormData({ ...formData, referredBy: e.target.value.toUpperCase() })}
                          className="w-full rounded-lg border border-white/10 bg-white/5 py-3 px-4 font-semibold text-xl text-center text-blue-400 focus:bg-white/10 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all placeholder:text-white/10"
                          placeholder="RS____"
                        />
                        {verifyingReferral && (
                          <div className="absolute right-5 top-1/2 -translate-y-1/2">
                            <Loader2 className="h-5 w-5 animate-spin text-blue-500" />
                          </div>
                        )}
                      </div>

                      {referredByName && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-2 bg-blue-500/10 border border-blue-500/20 rounded-lg p-3">
                          <CheckCircle className="h-4 w-4 text-emerald-400" />
                          <span className="text-[11px] font-bold text-emerald-50">Verified: {referredByName}</span>
                        </motion.div>
                      )}

                      {cardConfig.freeServices > 0 && <div className="pt-2 flex items-center gap-2 opacity-60">
                        <Gift className="h-3 w-3 text-blue-400" />
                        <span className="text-[11px] font-bold">{cardConfig.freeServices} {cardConfig.freeServices === 1 ? "Service" : "Services"} Commission-Free Applied</span>
                      </div>}
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="space-y-4 pt-4">
                  <button
                    onClick={() => {
                      if (formData.registrationType !== 'individual' && !formData.referredBy) {
                        toast({ title: "Incomplete", description: "Please enter the required code.", variant: "destructive" });
                        return;
                      }
                      setStep(8);
                    }}
                    className="w-full h-12 rounded-lg bg-blue-600 text-white font-bold transition-all hover:bg-blue-700 active:scale-[0.98] shadow-sm flex items-center justify-center gap-3"
                  >
                    Proceed to Bank Details
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button onClick={() => setStep(6)} className="w-full text-xs font-bold text-slate-400 hover:text-slate-600 transition-colors">Previous Step</button>
                </div>
              </motion.div>
            )}

            {step === 8 && (
              <motion.div
                key="s8"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="space-y-2">
                  <h3 className="text-lg font-semibold text-slate-800 tracking-tight">Bank Details</h3>
                  <p className="text-sm text-slate-500">Where your earnings are paid. You can skip this and add it later.</p>
                </div>

                <form onSubmit={handleBankSubmit} noValidate className="space-y-5">
                  <div className="space-y-1.5">
                    <label htmlFor="bank-holder" className="text-[10.5px] font-bold text-slate-400 ml-1">Account Holder Name</label>
                    <input id="bank-holder" disabled={verificationStatus.bank} aria-invalid={!!bankErrors.accountHolderName} value={formData.bankDetails.accountHolderName} onChange={e => setBankField("accountHolderName", sanitizeNameOnChange(e.target.value))} className={`w-full rounded-lg border bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white transition-all outline-none disabled:opacity-70 ${bankErrors.accountHolderName ? "border-red-400 focus:border-red-500" : "border-slate-200 focus:border-emerald-500"}`} placeholder="As per bank records" />
                    {bankErrors.accountHolderName && <p className="ml-1 text-[11px] font-semibold text-red-600">{bankErrors.accountHolderName}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="bank-account" className="text-[10.5px] font-bold text-slate-400 ml-1">Account Number</label>
                    <input id="bank-account" inputMode="numeric" disabled={verificationStatus.bank} aria-invalid={!!bankErrors.accountNumber} maxLength="18" value={formData.bankDetails.accountNumber} onChange={e => setBankField("accountNumber", e.target.value.replace(/\D/g, ''))} className={`w-full rounded-lg border bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white transition-all outline-none disabled:opacity-70 ${bankErrors.accountNumber ? "border-red-400 focus:border-red-500" : "border-slate-200 focus:border-emerald-500"}`} placeholder="Bank Account Number" />
                    {bankErrors.accountNumber && <p className="ml-1 text-[11px] font-semibold text-red-600">{bankErrors.accountNumber}</p>}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="bank-ifsc" className="text-[10.5px] font-bold text-slate-400 ml-1">IFSC Code</label>
                      <input id="bank-ifsc" disabled={verificationStatus.bank} aria-invalid={!!bankErrors.ifscCode} maxLength="11" value={formData.bankDetails.ifscCode} onChange={e => setBankField("ifscCode", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} className={`uppercase w-full rounded-lg border bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white transition-all outline-none disabled:opacity-70 ${bankErrors.ifscCode ? "border-red-400 focus:border-red-500" : "border-slate-200 focus:border-emerald-500"}`} placeholder="IFSC" />
                      {bankErrors.ifscCode && <p className="ml-1 text-[11px] font-semibold text-red-600">{bankErrors.ifscCode}</p>}
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="bank-name" className="text-[10.5px] font-bold text-slate-400 ml-1">Bank Name</label>
                      <input id="bank-name" disabled={verificationStatus.bank} aria-invalid={!!bankErrors.bankName} value={formData.bankDetails.bankName} onChange={e => setBankField("bankName", e.target.value.replace(/[^a-zA-Z\s]/g, ''))} className={`w-full rounded-lg border bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white transition-all outline-none disabled:opacity-70 ${bankErrors.bankName ? "border-red-400 focus:border-red-500" : "border-slate-200 focus:border-emerald-500"}`} placeholder="Bank Name" />
                      {bankErrors.bankName && <p className="ml-1 text-[11px] font-semibold text-red-600">{bankErrors.bankName}</p>}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 flex-shrink-0 bg-blue-50 rounded-full flex items-center justify-center text-blue-600">
                        <ShieldCheck className="h-5 w-5" />
                      </div>
                      <p className="text-[12.5px] text-slate-500 leading-relaxed max-w-[200px]">Double check your details. Settlements will be sent to this account weekly.</p>
                    </div>

                    {!verificationStatus.bank && (
                      <button type="button" onClick={handleVerifyBank} disabled={verifying.bank || isLoading} className="flex-shrink-0 bg-blue-100 text-blue-700 px-4 py-2 rounded-lg text-[11px] font-bold hover:bg-blue-200 transition-colors flex items-center gap-2 disabled:opacity-60">
                        {verifying.bank ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify Account"}
                      </button>
                    )}
                    {verificationStatus.bank && (
                      <div className="flex-shrink-0 flex items-center gap-1.5 text-blue-600 bg-blue-50 px-3 py-1.5 rounded-full border border-blue-200">
                        <CheckCircle className="h-4 w-4" />
                        <span className="text-[11px] font-bold">Verified</span>
                      </div>
                    )}
                  </div>

                  {bankErrors.form && (
                    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{bankErrors.form}</p>
                  )}

                  <div className="space-y-3">
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full h-14 rounded-xl bg-blue-600 text-white font-semibold text-xs transition-all hover:bg-blue-700 active:scale-[0.98] flex items-center justify-center gap-3 disabled:opacity-60"
                    >
                      {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Save &amp; Continue <ArrowRight className="h-4 w-4" /></>}
                    </button>

                    {/* type="button": skipping must never submit the bank form. */}
                    <button
                      type="button"
                      onClick={handleSkipBank}
                      disabled={isLoading}
                      className="w-full h-12 rounded-xl border border-blue-600 bg-blue-50 text-blue-700 font-semibold text-sm transition-all hover:bg-blue-100 active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      Skip for Now <ArrowRight className="h-4 w-4" />
                    </button>
                    <p className="text-center text-[12.5px] leading-relaxed text-slate-500">
                      No bank details yet? Add them anytime from <span className="font-bold text-slate-700">Profile → Bank Payout Info</span>. Payouts start once they are added.
                    </p>

                    <button type="button" onClick={() => { setBankErrors({}); setStep(7); }} className="w-full text-[11px] font-semibold text-slate-400 hover:text-slate-600 transition-colors">Previous</button>
                  </div>
                </form>
              </motion.div>
            )}

            {step === 9 && (
              <motion.form
                key="s9"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                onSubmit={handlePayment}
                className="space-y-6 py-2"
              >
                <div className="relative rounded-2xl bg-slate-950 p-8 text-white shadow-2xl overflow-hidden border border-white/5">
                  <div className="absolute -top-12 -right-12 h-32 w-32 bg-blue-500 rounded-full blur-[80px] opacity-20"></div>
                  <div className="absolute -bottom-12 -left-12 h-32 w-32 bg-blue-500 rounded-full blur-[60px] opacity-10"></div>

                  <div className="relative space-y-6">
                    <div className="flex items-center justify-between">
                      <div className="bg-blue-500/10 border border-blue-500/30 rounded-full px-3 py-1 flex items-center gap-1.5">
                        <ShieldCheck className="h-3 w-3 text-blue-400" />
                        <span className="text-[10.5px] font-semibold text-emerald-400">Security Verified</span>
                      </div>
                      <div className="h-10 w-10 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center">
                        <CreditCard className="h-5 w-5 text-white/40" />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-2xl font-bold tracking-tight">Local Expert <span className="text-blue-500">Tier</span></h3>
                      <p className="text-xs text-slate-400 font-medium">Activation Subscription</p>
                    </div>

                    <div className="flex items-baseline gap-2">
                      <span className="text-4xl font-semibold">₹{cardConfig.price}</span>
                      <span className="text-[12.5px] text-slate-500">One-Time Fee</span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 bg-white/5 rounded-2xl p-5 border border-white/10">
                      {[
                        { text: "Permanent Expert Badge", color: "emerald-400" },
                        { text: "Priority Business Queue", color: "emerald-400" },
                        { text: "24/7 Premium Support", color: "emerald-400" }
                      ].map((f, i) => (
                        <div key={i} className="flex items-center gap-3">
                          <CheckCircle className={`h-3 w-3 text-${f.color}`} />
                          <span className="text-[11px] font-bold text-slate-300 tracking-tight">{f.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full h-12 rounded-lg bg-blue-600 text-white font-bold transition-all hover:bg-blue-500 active:scale-[0.98] disabled:opacity-50 shadow-sm flex items-center justify-center gap-3 relative overflow-hidden group"
                  >
                    <AnimatePresence mode="wait">
                      {isLoading ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <motion.div key="pay-text" className="flex items-center gap-3">
                          <span>Activate My Account</span>
                          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </button>
                  <div className="flex flex-col items-center gap-4">
                    <button type="button" onClick={() => setStep(8)} className="text-xs font-bold text-slate-400 hover:text-slate-600 transition-colors">Previous</button>
                    <p className="text-[10.5px] font-medium text-slate-400 flex items-center gap-2">
                      <Lock className="h-3 w-3" /> Encrypted Payment Gateway
                    </p>
                  </div>
                </div>
              </motion.form>
            )}

            {step === 10 && (
              <motion.div
                key="s10"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="space-y-8 py-6 text-center"
              >
                <div className="flex flex-col items-center space-y-4">
                  <div className="h-24 w-24 bg-blue-50 rounded-2xl flex items-center justify-center shadow-sm border border-blue-100">
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: "spring", damping: 12 }}
                    >
                      <CheckCircle className="h-12 w-12 text-emerald-500" />
                    </motion.div>
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-2xl font-bold text-slate-900 tracking-tight">Application Sent</h3>
                    <p className="text-xs font-bold text-emerald-600">Verification in progress</p>
                  </div>
                </div>

                <div className="bg-slate-900 rounded-2xl p-8 text-white relative overflow-hidden text-left shadow-2xl">
                  <div className="absolute -top-10 -right-10 h-24 w-24 bg-blue-500 rounded-full blur-[60px] opacity-20"></div>
                  <p className="text-[11px] font-bold text-blue-400 mb-2 opacity-60">Local Expert Identity Code</p>
                  <p className="text-4xl font-semibold font-mono text-blue-400">{generatedCode}</p>
                  <p className="text-[10.5px] text-slate-400 mt-4">Save this code for your initial login and support inquiries.</p>
                </div>

                <div className="space-y-4">
                  <Link to="/provider/login" replace className="flex h-14 w-full items-center justify-center gap-3 bg-slate-100 text-slate-800 rounded-xl font-bold hover:bg-slate-900 hover:text-white transition-all active:scale-[0.98] group">
                    Enter Expert Dashboard
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </Link>
                  <p className="text-[11px] text-slate-400 leading-relaxed max-w-[280px] mx-auto font-bold">Our team will verify your credentials within 24 hours.</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        <div className="mt-6 text-center space-y-2">
          <p className="text-[11px] font-bold text-slate-400">
            Need help with registration?{" "}
            <Link to="/provider/support" className="text-blue-600 font-semibold hover:underline transition-all">
              Contact Support
            </Link>
          </p>
          <p className="text-[11px] font-bold text-slate-400">
            By registering, you agree to our{" "}
            <Link to="/provider/profile/terms" target="_blank" className="text-slate-600 hover:text-blue-600 hover:underline transition-colors">Terms & Conditions</Link>
            {" "}and{" "}
            <Link to="/provider/profile/privacy" target="_blank" className="text-slate-600 hover:text-blue-600 hover:underline transition-colors">Privacy Policy</Link>
          </p>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{
        __html: `
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #2563eb; border-radius: 10px; }
      `}} />
    </div >
  );
};

export default ProviderRegister;
