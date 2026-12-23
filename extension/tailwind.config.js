/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{html,ts}"
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: '#800020',
          primaryHover: '#600018',
          primaryDark: '#4A0012',
          soft: '#F8EEF0',
          base: '#FAF6F7',
          dark: '#E5D5D9',
          accent: '#7A5B63',
          text: '#241116',
          white: '#FFFFFF'
        }
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif']
      },
      boxShadow: {
        card: '0 1px 3px rgba(74, 0, 18, 0.06), 0 8px 24px -12px rgba(128, 0, 32, 0.10)',
        elevated: '0 12px 32px -12px rgba(74, 0, 18, 0.22)'
      }
    },
  },
  plugins: [],
}
