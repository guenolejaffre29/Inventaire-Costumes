/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f1f7ff",
          100: "#dfebff",
          200: "#bcdaff",
          300: "#8ec0ff",
          400: "#5c9dff",
          500: "#3f83f0",
          600: "#2f6fd1",
          700: "#2a5cae",
          800: "#274c8c",
          900: "#253f6e",
        },
      },
    },
  },
  plugins: [],
};
