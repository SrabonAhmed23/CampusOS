import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          900: "#08090B",
          800: "#14171F",
          700: "#242936",
        },
        midnight: "#08090B",
        ivory: "#FAF8F3",
        gold: "#FFC900",
      },
    },
  },
  plugins: [],
};

export default config;