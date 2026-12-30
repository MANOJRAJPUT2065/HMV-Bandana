import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        plum: {
          DEFAULT: "#5B2A86",
          hover: "#4A206E",
          soft: "#F3ECFA",
          border: "#D9C6EE",
        },
        teal: {
          DEFAULT: "#0F9D8A",
          hover: "#0C8272",
          soft: "#E6F7F4",
          border: "#B2E5DD",
        },
        warm: {
          bg: "#FAF8F5",
          surface: "#FFFFFF",
          subtle: "#F3EFE9",
          border: "#E6DFD5",
          text: "#1F1B24",
          muted: "#645C6B",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
} satisfies Config;
