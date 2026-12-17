/**
 * Asks the person to prove a mobile number by OTP, from anywhere in the app.
 * <MobileOtpDialog /> shows the question; the promise says if it was proved.
 */
let show = null;

export const onMobileOtpAsked = (fn) => {
  show = fn;
  return () => { if (show === fn) show = null; };
};

export const proveMobile = (mobile) =>
  new Promise((resolve) => {
    if (!show || !/^\d{10}$/.test(String(mobile || ""))) resolve(false);
    else show({ mobile: String(mobile), done: resolve });
  });
