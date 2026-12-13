export const normalizeMsisdn = (value) => {
  const digits = String(value ?? "").replace(/\D/g, "");
  const localDigits = digits.startsWith("880") ? digits.slice(3) : digits;
  const subscriberDigits = localDigits.startsWith("0") ? localDigits.slice(1) : localDigits;
  return subscriberDigits.length > 10 ? subscriberDigits.slice(-10) : subscriberDigits;
};

export const formatLocalMsisdn = (value) => {
  const normalized = normalizeMsisdn(value);
  return normalized ? `0${normalized}` : "";
};
