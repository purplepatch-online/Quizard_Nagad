export const getLocalStorage = (key, defaultValue = null) => {
  if (typeof window !== "undefined") {
    const value = localStorage.getItem(key);
    return value ? value : defaultValue;
  }
  return defaultValue;
};

export const setLocalStorage = (key, value) => {
  if (typeof window !== "undefined") {
    localStorage.setItem(key, value);
  }
};

export const removeLocalStorage = (key) => {
  if (typeof window !== "undefined") {
    localStorage.removeItem(key);
  }
};

export const getSessionStorage = (key, defaultValue = null) => {
  if (typeof window !== "undefined") {
    const value = sessionStorage.getItem(key);
    return value ? value : defaultValue;
  }
  return defaultValue;
};

export const setSessionStorage = (key, value) => {
  if (typeof window !== "undefined") {
    sessionStorage.setItem(key, value);
  }
};

export const removeSessionStorage = (key) => {
  if (typeof window !== "undefined") {
    sessionStorage.removeItem(key);
  }
};
