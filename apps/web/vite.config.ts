import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Savvy's API (PORT in .env). Not 4000, which other local projects often use.
    proxy: { "/api": "http://localhost:4100" },
    // Hostnames other than localhost that may reach this server (your ngrok address).
    allowedHosts: ["paltry-drainage-foothold.ngrok-free.dev"],
  },
});
