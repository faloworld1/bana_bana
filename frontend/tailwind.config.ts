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
        // Marketplace : fond blanc, une seule couleur forte (vert champ), le reste en neutres.
        bana: {
          green: "#0E7A4D",
          "green-light": "#12935D",
          "green-dark": "#0A5C3A",
          gold: "#F5B700",
          earth: "#7A5230",
          cream: "#F4F5F2",
          orange: "#F08C00",
        },
        ink: "#1C1F1D",
        muted: "#646B67",
        line: "#E3E6E2",
        surface: "#F4F5F2",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
