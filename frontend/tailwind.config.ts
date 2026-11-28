import type { Config } from "tailwindcss";

export default {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: "#090A0E",
          900: "#0F1117",
          850: "#13161F",
          800: "#181B26",
          750: "#1E2230",
          700: "#272D3D",
          600: "#363E54",
        },
        navy: {
          950: "#090A0E",
          900: "#0F1117",
          800: "#181B26",
          700: "#222636",
          600: "#2D3349",
          500: "#3D4663",
        },
        sentinel: {
          purple: "#7C3AED",
          purpleLight: "#8B5CF6",
          blue: "#3B82F6",
          cyan: "#06B6D4",
          emerald: "#10B981",
          amber: "#F59E0B",
          rose: "#F43F5E",
          red: "#EF4444",
        },
        financial: {
          success: "#10B981",
          warning: "#F59E0B",
          danger: "#EF4444",
          neutral: "#94A3B8",
        }
      },
    },
  },
  plugins: [],
} satisfies Config;
