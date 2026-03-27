import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
      colors: {
        dark: {
          bg: "#0B0F14",
          raised: "#111827",
          surface: "#151d2e",
          hover: "#1a2332",
          active: "#1e3050",
          border: "#1e2d45",
          "border-subtle": "#162032",
        },
        text: {
          primary: "#E6EDF3",
          secondary: "#9BA7B4",
          muted: "#4a6080",
        },
        brand: {
          50: "#eef2ff",
          100: "#e0e7ff",
          400: "#818cf8",
          500: "#6366f1",
          600: "#4f46e5",
          700: "#4338ca",
        },
        ride: {
          50: "#0f1a2e",
          100: "#132040",
          400: "#60a5fa",
          500: "#3b82f6",
          600: "#2563eb",
          glow: "rgba(59, 130, 246, 0.15)",
        },
        food: {
          50: "#1a1510",
          100: "#2a1f10",
          400: "#fb923c",
          500: "#f97316",
          600: "#ea580c",
          glow: "rgba(249, 115, 22, 0.15)",
        },
        sidebar: {
          bg: "#0a0e15",
          surface: "#0f1420",
          hover: "#141c2c",
          active: "#1a2640",
          border: "#1a2538",
          muted: "#3d5070",
          text: "#8599b4",
          bright: "#d4e0f0",
        },
      },
      animation: {
        "slide-up": "slideUp 0.4s cubic-bezier(0.16, 1, 0.3, 1)",
        "fade-in": "fadeIn 0.3s ease-out",
        "pulse-slow": "pulse 3s ease-in-out infinite",
        "glow": "glow 2s ease-in-out infinite alternate",
      },
      keyframes: {
        slideUp: {
          "0%": { transform: "translateY(24px)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        glow: {
          "0%": { opacity: "0.5" },
          "100%": { opacity: "1" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
