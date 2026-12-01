import axios from "axios";

// Shared HTTP client for the storefront.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:8000/api",
  withCredentials: true,
});

export default api;

export function resolveImageUrl(image) {
  if (!image) return "";
  const apiOrigin = new URL(api.defaults.baseURL, window.location.origin).origin;
  return new URL(image, apiOrigin + "/").href;
}
