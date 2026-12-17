// Strips everything that is not a digit. Used to clean a phone number before
// it is handed to the payment gateway's prefill.
export function onlyDigits(value) {
  return String(value ?? "").replace(/\D/g, "");
}
