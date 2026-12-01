import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Vite ki setting file
// plugins: react() -> React (JSX) chalane ke liye zaroori hai
// (pehle react() ki jagah sirf react likha tha, wo bug tha)
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
  },
});
