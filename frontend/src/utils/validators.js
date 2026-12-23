export const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());
export const MIN_PASSWORD = 8;
export const isStrongEnough = (v) => String(v).length >= MIN_PASSWORD;
