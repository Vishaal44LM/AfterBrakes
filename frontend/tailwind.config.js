import colors from 'tailwindcss/colors';

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        gray: colors.neutral,
        brand: {
          blue: '#2B5CE0',
        },
      },
      fontFamily: {
        sans: ['Manrope', 'sans-serif'],
        mono: ['Manrope', 'sans-serif'], // one typeface everywhere, numbers included
        tillana: ['Tillana', 'cursive'],
      },
    },
  },
  future: {
    hoverOnlyWhenSupported: true,
  },
  plugins: [],
}
