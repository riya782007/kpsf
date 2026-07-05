import type { Config } from "tailwindcss";

/**
 * KPSF design system — premium consulting aesthetic.
 * Navy primary, warm gold accent, generous whitespace.
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          50: "#f0f4f9",
          100: "#dce5f0",
          200: "#bccbe2",
          300: "#92aacd",
          400: "#6284b3",
          500: "#41669a",
          600: "#325180",
          700: "#2a4268",
          800: "#263957",
          900: "#0f1f38",
          950: "#0a1526",
        },
        gold: {
          50: "#fbf8eb",
          100: "#f6eecb",
          200: "#eeda9a",
          300: "#e4c160",
          400: "#dcab38",
          500: "#cc932a",
          600: "#b07322",
          700: "#8d551f",
          800: "#754520",
          900: "#653a20",
        },
        surface: "#f8f9fb",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-fraunces)", "Georgia", "serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(15,31,56,0.06), 0 4px 16px rgba(15,31,56,0.06)",
        "card-hover":
          "0 2px 4px rgba(15,31,56,0.08), 0 8px 28px rgba(15,31,56,0.10)",
      },
    },
  },
  plugins: [],
};

export default config;
