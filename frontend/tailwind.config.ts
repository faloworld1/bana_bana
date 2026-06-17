import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bana: {
          green: "#2D6A4F",
          "green-light": "#40916C",
          "green-dark": "#1B4332",
          gold: "#E9C46A",
          earth: "#8B5E3C",
          cream: "#FEFAE0",
          orange: "#F4A261",
        },
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
