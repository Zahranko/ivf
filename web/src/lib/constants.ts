// Zero-dependency: proxy.ts imports this.

// The short-lived access token (a JWT) and the refresh token that renews it.
export const SESSION_COOKIE = "ivf_session";
export const REFRESH_COOKIE = "ivf_refresh";

// The patient's device id: 32 random bytes minted by this server the first
// time a browser reaches the patient sign-in, kept for years, HttpOnly. The
// API ties a patient account to the hash of the first one that signs in.
export const DEVICE_COOKIE = "ivf_device";
export const DEVICE_MAX_AGE = 10 * 365 * 24 * 60 * 60;

export const PATIENT_LOGIN = "/login";
export const STAFF_LOGIN = "/staff/login";
export const PATIENT_HOME = "/journey";
export const STAFF_HOME = "/dashboard";
