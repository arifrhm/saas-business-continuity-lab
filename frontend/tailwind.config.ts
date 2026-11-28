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
        navy: {
          950: "#061325",
          900: "#0A2647",
          800: "#144272",
          700: "#205295",
          600: "#2C74B3",
          500: "#3E92CC",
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
