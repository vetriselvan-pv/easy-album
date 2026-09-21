/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{html,ts}"
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          base: '#EFE9E3',
          dark: '#D5CEC4',
          accent: '#A89F91',
          text: '#2A2A2A',
          white: '#FDFCFB'
        }
      }
    },
  },
  plugins: [],
}
