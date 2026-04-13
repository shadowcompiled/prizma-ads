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
        heebo: ["Heebo", "Arial", "sans-serif"],
      },
      colors: {
        brand: {
          navy: "#1a1f3c",
          orange: "#f97316",
        },
      },
    },
  },
  plugins: [],
};

export default config;
