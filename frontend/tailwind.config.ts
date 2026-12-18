import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          900: "#0B1650",
          800: "#1B365D",
          700: "#2B4C7E",
        },
      },
    },
  },
  plugins: [],
};

export default config;