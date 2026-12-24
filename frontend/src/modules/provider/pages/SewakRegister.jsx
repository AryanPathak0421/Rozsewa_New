import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import * as LucideIcons from "lucide-react";
import {
  Store, User, Phone, MapPin, Briefcase, ArrowRight, ArrowLeft, Loader2,
  ShieldCheck, CheckCircle, Navigation, Clock,
  Car, Building, GraduationCap, Home, Utensils, HardHat, Truck, Wrench, FileText, Camera, Upload, Image as ImageIcon, ChevronRight, X, Building2,
  Layers, Sparkles, Map, Heart, Smartphone, Lock, Eye, EyeOff
} from "lucide-react";
import logoImg from "@/assets/RozSewa.png";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/context/AuthContext";
import API from "@/lib/api";
import AddressLocator from "@/modules/provider/components/AddressLocator";
import KycBadge from "@/modules/provider/components/KycBadge";
import useSelfieCamera from "@/hooks/useSelfieCamera";
import { validateEmail, sanitizeEmail } from "@/lib/emailValidation";
import { validatePhone, sanitizePhone } from "@/lib/phoneValidation";
import { validateName, sanitizeName, sanitizeNameOnChange } from "@/lib/nameValidation";

// The steps were renumbered: a number saved by the older form is not read.
const STEP_KEY = "sewakRegStep2";
const LAST_STEP = 6; // success

const SewakRegister = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { signup } = useAuth();
  const [step, setStep] = useState(() => {
    const saved = sessionStorage.getItem(STEP_KEY);
    return saved ? parseInt(saved, 10) : 1;
  });

  useEffect(() => {
    if (step === LAST_STEP) {
      sessionStorage.removeItem(STEP_KEY);
      sessionStorage.removeItem("sewakRegData");
      sessionStorage.removeItem("sewakRegStatus");
    } else {
      sessionStorage.setItem(STEP_KEY, step.toString());
    }
  }, [step]);
  const [coords, setCoords] = useState([0, 0]);
  // Insta Work services a Sewak can take (admin-fixed Sewak rate). Empty when
  // Insta Work is off or nothing is offered to Sewaks, and then it isn't asked.
  const [instaCatalog, setInstaCatalog] = useState([]);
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
    const saved = sessionStorage.getItem("sewakRegData");
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return {
      mobile: "",
      otp: "",
      businessType: "service_provider",
      vendorType: "", // Category ID
      subServices: [],
      ownerName: "",
      email: "",
      shopName: "",
      kycAadhaar: "",
      kycAadhaarPhoto: "",
      kycAadhaarBackPhoto: "",
      kycPanNumber: "",
      kycPanPhoto: "",
      kycLicence: "",
      licenceDob: "",
      kycLicencePhoto: "",
      profileImage: "",
      type: "individual",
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
    if (step !== LAST_STEP) {
      sessionStorage.setItem("sewakRegData", JSON.stringify(formData));
    }
  }, [formData, step]);

  const [verificationStatus, setVerificationStatus] = useState(() => {
    const saved = sessionStorage.getItem("sewakRegStatus");
    if (saved) {
      try { return JSON.parse(saved); } catch(e) {}
    }
    return {
      aadhaar: false,
      pan: false,
      bank: false,
      email: false
    };
  });

  useEffect(() => {
    if (step !== LAST_STEP) {
      sessionStorage.setItem("sewakRegStatus", JSON.stringify(verificationStatus));
    }
  }, [verificationStatus, step]);
  const [emailOtp, setEmailOtp] = useState("");
  const [showEmailOtpField, setShowEmailOtpField] = useState(false);
  const [verifying, setVerifying] = useState({ aadhaar: false, pan: false, licence: false, bank: false, email: false });
  const [aadhaarSessionId, setAadhaarSessionId] = useState("");
  const [aadhaarOtp, setAadhaarOtp] = useState("");

  const formDataRef = useRef(formData);
  const coordsRef = useRef(coords);

  useEffect(() => {
    formDataRef.current = formData;
  }, [formData]);

  useEffect(() => {
    coordsRef.current = coords;
  }, [coords]);

  const [generatedCode, setGeneratedCode] = useState("");

  useEffect(() => {
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    setFetchingCats(true);
    try {
      const { data } = await API.get("/provider/categories?providerType=sewak");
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
    // Show the picture at once; it is kept only if the upload works.
    setSelfiePreview(URL.createObjectURL(file));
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
        toast({ title: "Mobile Verified", description: "Now choose the work you do." });
      }
    } catch (err) {
      toast({ title: "Invalid OTP", description: err.response?.data?.message || "Please enter the correct verification code.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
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

  const licenceTyped = !!(formData.kycLicence || "").trim();

  const handleVerifyLicence = async () => {
    if (!/^[A-Z]{2}[A-Z0-9]{8,16}$/.test(formData.kycLicence || "")) {
      return toast({ title: "Invalid licence number", description: "Enter it as printed on the card, like MH1420110012345.", variant: "destructive" });
    }
    if (!formData.licenceDob) {
      return toast({ title: "Date of birth needed", description: "Enter the date of birth on your licence.", variant: "destructive" });
    }
    setVerifying(prev => ({ ...prev, licence: true }));
    try {
      const { data } = await API.post("/verify/driving_licence", { licence_number: formData.kycLicence, dob: formData.licenceDob });
      if (data.manualReview) markManual("licence", data.message);
      else {
        setVerificationStatus(prev => ({ ...prev, licence: true }));
        toast({ title: "Licence Verified", description: "Driving licence verified successfully." });
      }
    } catch (err) {
      toast({ title: "Verification Failed", description: err.response?.data?.message || err.message, variant: "destructive" });
    } finally {
      setVerifying(prev => ({ ...prev, licence: false }));
    }
  };

  const handleVerifyBank = async () => {
    const { accountNumber, ifscCode, accountHolderName } = formData.bankDetails;
    if (!accountNumber || !ifscCode || !accountHolderName) {
      return toast({ title: "Incomplete Details", description: "Please enter Account Number, IFSC, and Holder Name.", variant: "destructive" });
    }
    const sanitizedHolderName = sanitizeName(accountHolderName);
    const nameValidation = validateName(sanitizedHolderName);
    if (!nameValidation.isValid) {
      return toast({ title: "Invalid Name", description: nameValidation.message, variant: "destructive" });
    }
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
        toast({ title: "Verification Failed", description: "Bank verification failed.", variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Verification Error", description: err.response?.data?.message || err.message, variant: "destructive" });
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

  const finalizeSignupDirectly = async (overrides = {}) => {
    setIsLoading(true);
    try {
      const finalData = {
        ...formDataRef.current,
        location: { type: 'Point', coordinates: coordsRef.current },
        ...overrides
      };
      delete finalData.licenceDob;
      const signupRes = await signup(finalData, 'sewak');
      if (signupRes.success) {
        setGeneratedCode(signupRes.data.vendorCode);
        setStep(LAST_STEP);
      } else {
        toast({
          title: "Signup Failed",
          description: signupRes.error,
          variant: "destructive"
        });
      }
    } catch (err) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleBankSubmit = async (e) => {
    e.preventDefault();
    const { accountNumber, ifscCode, accountHolderName } = formData.bankDetails;
    const sanitizedHolderName = sanitizeName(accountHolderName);
    const nameValidation = validateName(sanitizedHolderName);
    if (!nameValidation.isValid) return toast({ title: "Invalid Name", description: nameValidation.message, variant: "destructive" });
    if (sanitizedHolderName.length < 3) return toast({ title: "Invalid Name", description: "Account holder name must be at least 3 characters.", variant: "destructive" });
    setFormData(prev => ({
      ...prev,
      bankDetails: { ...prev.bankDetails, accountHolderName: sanitizedHolderName }
    }));

    if (!/^\d{11,17}$/.test(accountNumber)) return toast({ title: "Invalid Account Number", description: "Account number must be between 11 and 17 digits.", variant: "destructive" });
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode)) return toast({ title: "Invalid IFSC", description: "Please enter a valid 11-character IFSC code.", variant: "destructive" });

    if (!verificationStatus.bank) return toast({ title: "Verification Required", description: "Please verify your bank account to continue.", variant: "destructive" });

    await finalizeSignupDirectly();
  };

  const handleSkipBank = async () => {
    await finalizeSignupDirectly({ bankDetails: null });
  };

  useEffect(() => {
    if (step !== 3) return;
    let cancelled = false;
    API.get("/insta/services", { params: formData.city ? { city: formData.city } : {} })
      .then(({ data }) => {
        if (cancelled) return;
        const list = data?.enabled ? (data.services || []) : [];
        setInstaCatalog(list.filter(sv => Array.isArray(sv.availableFor) && sv.availableFor.includes("sewak")
          // Only the chosen category's services.
          && !!sv.categoryId && String(sv.categoryId) === String(formData.vendorType)));
      })
      .catch(() => { if (!cancelled) setInstaCatalog([]); });
    return () => { cancelled = true; };
  }, [step, formData.city, formData.vendorType]);

  const toggleInstaService = (id) => setFormData(prev => {
    const current = Array.isArray(prev.instaServices) ? prev.instaServices : [];
    return { ...prev, instaServices: current.includes(id) ? current.filter(x => x !== id) : [...current, id] };
  });

  const stepTitles = [
    "Verify Mobile", "Your Work", "Sewak Profile", "Identity Photo", "Bank Details", "Success"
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
                {step < LAST_STEP ? `Step ${step} of ${LAST_STEP - 1}` : 'Completed'}
              </span>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="max-w-[240px] mx-auto h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${(step / LAST_STEP) * 100}%` }}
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
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => { setStep(1); setOtpSent(false); setFormData({ ...formData, otp: "" }); }} className="p-3 bg-slate-50 border border-slate-100 rounded-lg hover:bg-white hover:border-blue-500 transition-all text-slate-500">
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="space-y-0.5">
                    <h3 className="text-lg font-semibold text-slate-800 tracking-tight">Choose your category</h3>
                    <p className="text-[13px] text-slate-500">The work you do. Jobs come to you from this category.</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 gap-3 max-h-[480px] overflow-y-auto pr-2 custom-scrollbar pb-4">
                  {fetchingCats ? (
                    <div className="col-span-full py-20 flex flex-col items-center justify-center space-y-3">
                      <Loader2 className="h-8 w-8 animate-spin text-blue-500 opacity-20" />
                      <p className="text-xs font-bold text-slate-400 animate-pulse">Loading categories...</p>
                    </div>
                  ) : categories.length === 0 ? (
                    <div className="col-span-full space-y-3 py-14 text-center">
                      <p className="text-[13.5px] text-slate-500">The categories could not be loaded.</p>
                      <button type="button" onClick={fetchCategories} className="h-11 rounded-xl border border-slate-200 px-5 text-[14px] font-semibold text-slate-900">Try again</button>
                    </div>
                  ) : categories.map(c => (
                    <button
                      key={c._id}
                      type="button"
                      onClick={() => {
                        if (!c.isComingSoon) {
                          setFormData({ ...formData, businessType: "service_provider", vendorType: c._id, subServices: [], ...(formData.vendorType === c._id ? {} : { instaServices: [] }) });
                          setStep(3);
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

            {step === 3 && (
              <motion.form
                key="s3"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                onSubmit={e => {
                  e.preventDefault();
                  const sanitizedOwnerName = sanitizeName(formData.ownerName);
                  const nameValidation = validateName(sanitizedOwnerName);
                  if (!nameValidation.isValid) return toast({ title: "Invalid Name", description: nameValidation.message, variant: "destructive" });
                  if (sanitizedOwnerName.length < 3) return toast({ title: "Invalid Name", description: "Owner name must be at least 3 characters long.", variant: "destructive" });
                  setFormData(prev => ({ ...prev, ownerName: sanitizedOwnerName }));

                  if (!/^\d{6}$/.test(formData.pincode || "")) return toast({ title: "PIN Code Required", description: "Tap Auto-Locate or enter your 6-digit PIN code.", variant: "destructive" });
                  if (formData.email && !validateEmail(formData.email)) return toast({ title: "Invalid Email", description: "Please enter a valid email address.", variant: "destructive" });
                  if (formData.kycAadhaar && !/^\d{12}$/.test(formData.kycAadhaar)) return toast({ title: "Invalid Aadhaar", description: "Aadhaar number must be exactly 12 digits.", variant: "destructive" });
                  if (formData.kycPanNumber && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(formData.kycPanNumber)) return toast({ title: "Invalid PAN", description: "Please enter a valid PAN number format.", variant: "destructive" });
                  if (formData.password.length < 6) return toast({ title: "Weak Password", description: "Password must be at least 6 characters long.", variant: "destructive" });
                  if (formData.password !== formData.confirmPassword) return toast({ title: "Password Mismatch", description: "Passwords do not match.", variant: "destructive" });


                  if (formData.instaWork && instaCatalog.length > 0 && !(formData.instaServices || []).length) {
                    return toast({ title: "Choose Insta Work services", description: "Pick at least one service, or untick Insta Work.", variant: "destructive" });
                  }

                  if (!verificationStatus.aadhaar && !verificationStatus.pan) {
                    return toast({ title: "Verification Required", description: "Please check either your Aadhaar or your PAN.", variant: "destructive" });
                  }

                  // Optional, but a number that is given must be checked.
                  if (licenceTyped && !verificationStatus.licence) {
                    return toast({ title: "Check your driving licence", description: "Tap Verify Licence, or clear the number to go on without it.", variant: "destructive" });
                  }

                  let hasPhotos = false;
                  if (verificationStatus.aadhaar && formData.kycAadhaarPhoto && formData.kycAadhaarBackPhoto) {
                      hasPhotos = true;
                  }
                  if (verificationStatus.pan && formData.kycPanPhoto) {
                      hasPhotos = true;
                  }

                  if (hasPhotos) setStep(4);
                  else toast({ title: "Documents Required", description: "Please upload photos of the same card you checked: Aadhaar (front and back) or PAN.", variant: "destructive" });
                }}
                className="space-y-6"
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[10.5px] font-bold text-slate-400 ml-1">Owner Full Name</label>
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
                  </div>
                  <div className="rounded-2xl border border-slate-200 p-3.5 space-y-4" data-register-address>
                    <div className="flex items-center justify-between px-1">
                      <label className="text-[11px] font-bold text-slate-400">Your Address</label>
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

                  <div className="space-y-1.5" data-licence>
                    <div className="flex items-center justify-between ml-1">
                      <label className="text-[10.5px] font-bold text-slate-400">Driving Licence (Optional)</label>
                      {licenceTyped && !verificationStatus.licence && (
                        <button type="button" onClick={handleVerifyLicence} disabled={verifying.licence || formData.kycLicence.length < 10 || !formData.licenceDob} className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-1 rounded-md hover:bg-blue-100 transition-colors flex items-center gap-1 shadow-sm disabled:opacity-50">
                          {verifying.licence ? <Loader2 className="h-3 w-3 animate-spin" /> : "Verify Licence"}
                        </button>
                      )}
                      <KycBadge state={verificationStatus.licence} />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <input maxLength="18" aria-label="Driving licence number" disabled={verificationStatus.licence === true} value={formData.kycLicence || ""} onChange={e => { const v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); setFormData(prev => ({ ...prev, kycLicence: v })); setVerificationStatus(prev => ({ ...prev, licence: false })); }} className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white focus:border-blue-500 transition-all outline-none uppercase placeholder:normal-case placeholder:text-slate-300 disabled:opacity-70" placeholder="Licence number" />
                      {licenceTyped && (
                        <label className="block">
                          <span className="mb-1 ml-1 block text-[10.5px] font-bold text-slate-400 md:hidden">Date of birth on the licence</span>
                          <input type="date" aria-label="Date of birth on the licence" max={new Date().toISOString().slice(0, 10)} disabled={verificationStatus.licence === true} value={formData.licenceDob || ""} onChange={e => { const v = e.target.value; setFormData(prev => ({ ...prev, licenceDob: v })); setVerificationStatus(prev => ({ ...prev, licence: false })); }} className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white focus:border-blue-500 transition-all outline-none disabled:opacity-70" />
                        </label>
                      )}
                    </div>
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

                  {/* Insta Work: instant jobs near you, at RozSewa's fixed rate. */}
                  {instaCatalog.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-3" data-insta-register>
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!formData.instaWork}
                          onChange={e => setFormData({ ...formData, instaWork: e.target.checked, instaServices: e.target.checked ? (formData.instaServices || []) : [] })}
                          className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500"
                        />
                        <div className="flex flex-col">
                          <span className="text-xs font-bold text-slate-800">Insta Work</span>
                          <span className="text-[10.5px] font-medium text-slate-500">Get instant jobs near you at RozSewa's fixed rate</span>
                        </div>
                      </label>
                      {formData.instaWork && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {instaCatalog.map(sv => {
                            const on = (formData.instaServices || []).includes(sv._id);
                            return (
                              <button
                                key={sv._id}
                                type="button"
                                onClick={() => toggleInstaService(sv._id)}
                                className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 text-left transition-colors ${on ? "border-blue-500 bg-blue-50" : "border-slate-200 bg-white hover:border-blue-300"}`}
                              >
                                <span className="min-w-0">
                                  <span className="block truncate text-xs font-bold text-slate-800">{sv.name}</span>
                                  <span className="block text-[11px] font-semibold text-emerald-700">₹{sv.sewakRate}{sv.unitLabel ? ` / ${sv.unitLabel}` : ""}</span>
                                </span>
                                <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300"}`}>
                                  {on && <CheckCircle className="h-3 w-3" />}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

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
                      {['kycAadhaarPhoto', 'kycAadhaarBackPhoto', 'kycPanPhoto', ...(licenceTyped ? ['kycLicencePhoto'] : [])].map(type => (
                        <label key={type} className={`relative group flex flex-col items-center justify-center h-24 rounded-lg border-2 border-dashed transition-all cursor-pointer overflow-hidden ${formData[type] ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:bg-slate-50 hover:border-blue-200'}`}>
                          <input type="file" accept="image/*" className="hidden" onChange={e => handleFileUpload(e, type)} />
                          {formData[type] ? (
                            <img src={formData[type]} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex flex-col items-center space-y-2 text-center p-2">
                              {uploadingDoc === type ? <Loader2 className="h-6 w-6 animate-spin text-blue-500" /> : <Upload className="h-6 w-6 text-slate-300 group-hover:text-blue-500 transition-colors" />}
                              <span className="text-[10.5px] font-bold text-slate-400 group-hover:text-blue-600 transition-colors">
                                {type === 'kycAadhaarPhoto' ? 'Aadh-Front' : type === 'kycAadhaarBackPhoto' ? 'Aadh-Back' : type === 'kycPanPhoto' ? 'PAN Card' : 'Licence'}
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

                </div>

                <div className="space-y-4">
                  <button type="submit" disabled={!!uploadingDoc} className="w-full h-12 rounded-lg bg-blue-600 text-white font-bold transition-all hover:bg-blue-700 active:scale-[0.98] disabled:opacity-50 shadow-sm text-xs">
                    {uploadingDoc ? 'Securing Media...' : 'Finalize Profile'}
                  </button>
                  <button type="button" onClick={() => setStep(2)} className="w-full text-xs font-bold text-slate-400 hover:text-slate-600 transition-colors">Previous Step</button>
                </div>
              </motion.form>
            )}

            {step === 4 && (
              <motion.div
                key="s4"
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
                    onClick={() => setStep(5)}
                    disabled={!formData.profileImage}
                    className="w-full h-12 rounded-lg bg-blue-600 text-white font-bold transition-all hover:bg-blue-700 active:scale-[0.98] disabled:opacity-50 shadow-sm text-xs"
                  >
                    Save & Continue
                  </button>
                  <button onClick={() => setStep(3)} className="text-xs font-bold text-slate-400 hover:text-slate-600 transition-colors">Information Review</button>
                </div>
              </motion.div>
            )}

            {step === 5 && (
              <motion.div
                key="s5"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="space-y-2">
                  <h3 className="text-lg font-semibold text-slate-800 tracking-tight">Standard Settlement Bank</h3>
                  <p className="text-[11px] font-bold text-blue-600">Payout Details</p>
                </div>

                <form onSubmit={handleBankSubmit} className="space-y-5">
                  <div className="space-y-1.5">
                    <label className="text-[10.5px] font-bold text-slate-400 ml-1">Account Holder Name</label>
                    <input required disabled={verificationStatus.bank} value={formData.bankDetails.accountHolderName} onChange={e => setFormData({ ...formData, bankDetails: { ...formData.bankDetails, accountHolderName: sanitizeNameOnChange(e.target.value) } })} className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white focus:border-blue-500 transition-all outline-none disabled:opacity-70" placeholder="As per bank records" />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10.5px] font-bold text-slate-400 ml-1">Account Number</label>
                    <input required disabled={verificationStatus.bank} minLength="11" maxLength="17" value={formData.bankDetails.accountNumber} onChange={e => setFormData({ ...formData, bankDetails: { ...formData.bankDetails, accountNumber: e.target.value.replace(/\D/g, '') } })} className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white focus:border-blue-500 transition-all outline-none disabled:opacity-70" placeholder="Bank Account Number" />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-[10.5px] font-bold text-slate-400 ml-1">IFSC Code</label>
                      <input required disabled={verificationStatus.bank} maxLength="11" value={formData.bankDetails.ifscCode} onChange={e => setFormData({ ...formData, bankDetails: { ...formData.bankDetails, ifscCode: e.target.value.toUpperCase() } })} className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white focus:border-blue-500 transition-all outline-none uppercase disabled:opacity-70" placeholder="IFSC" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[10.5px] font-bold text-slate-400 ml-1">Bank Name</label>
                      <input required disabled={verificationStatus.bank} value={formData.bankDetails.bankName} onChange={e => setFormData({ ...formData, bankDetails: { ...formData.bankDetails, bankName: e.target.value.replace(/[^a-zA-Z\s]/g, '') } })} className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 font-semibold text-sm text-slate-900 focus:bg-white focus:border-blue-500 transition-all outline-none disabled:opacity-70" placeholder="Bank Name" />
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
                      <button type="button" onClick={handleVerifyBank} disabled={verifying.bank} className="flex-shrink-0 bg-blue-100 text-blue-700 px-4 py-2 rounded-lg text-[11px] font-bold hover:bg-blue-200 transition-colors flex items-center gap-2">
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

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full h-14 rounded-xl bg-blue-600 text-white font-semibold text-xs transition-all hover:bg-blue-700 active:scale-[0.98] flex items-center justify-center gap-3"
                  >
                    {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Complete Registration <ArrowRight className="h-4 w-4" /></>}
                  </button>
                  <div className="flex flex-col items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSkipBank}
                      disabled={isLoading}
                      className="text-[11px] font-semibold text-slate-400 hover:text-slate-600 transition-colors disabled:opacity-50"
                    >
                      Skip for now
                    </button>
                    <button type="button" onClick={() => setStep(4)} className="text-[12.5px] text-slate-300 hover:text-slate-500 transition-colors">Previous</button>
                  </div>
                </form>
              </motion.div>
            )}

            {step === LAST_STEP && (
              <motion.div
                key="s6"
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
                  <p className="text-[11px] font-bold text-blue-400 mb-2 opacity-60">Sewak Identity Code</p>
                  <p className="text-4xl font-semibold font-mono text-blue-400">{generatedCode}</p>
                  <p className="text-[10.5px] text-slate-400 mt-4">Save this code for your initial login and support inquiries.</p>
                </div>

                <div className="space-y-4">
                  <Link to="/provider/login" replace className="flex h-14 w-full items-center justify-center gap-3 bg-slate-100 text-slate-800 rounded-xl font-bold hover:bg-slate-900 hover:text-white transition-all active:scale-[0.98] group">
                    Enter Sewak Dashboard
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

export default SewakRegister;
