/** Loads the Razorpay checkout. False when it can't be reached. */
export const loadRazorpay = () =>
  new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    // A connection that neither loads nor fails must not leave the button spinning.
    const giveUp = setTimeout(() => resolve(!!window.Razorpay), 15000);
    const done = () => { clearTimeout(giveUp); resolve(!!window.Razorpay); };
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = done;
    script.onerror = done;
    document.body.appendChild(script);
  });
