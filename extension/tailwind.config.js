/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{html,ts}"
  ],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        // Legacy brand aliases aligned with the Editorial Modern spec
        brand: {
          primary: '#800020',
          primaryHover: '#69001A',
          primaryDark: '#4A0012',
          soft: '#FBF1F3',
          base: '#FAF7F6',
          dark: '#E6DCDD',
          accent: '#584141',
          text: '#251819',
          white: '#FFFFFF',
        },
        // Theme-aware semantic tokens backed by CSS custom properties from _themes.scss
        ea: {
          primary: 'var(--ea-primary)',
          'primary-hover': 'var(--ea-primary-hover)',
          'primary-container': 'var(--ea-primary-container)',
          'on-primary': 'var(--ea-on-primary)',
          'on-primary-container': 'var(--ea-on-primary-container)',
          secondary: 'var(--ea-secondary)',
          'secondary-container': 'var(--ea-secondary-container)',
          tertiary: 'var(--ea-tertiary)',
          success: 'var(--ea-success)',
          'success-container': 'var(--ea-success-container)',
          warning: 'var(--ea-warning)',
          'warning-container': 'var(--ea-warning-container)',
          info: 'var(--ea-info)',
          'info-container': 'var(--ea-info-container)',
          error: 'var(--ea-error)',
          'error-container': 'var(--ea-error-container)',
          background: 'var(--ea-background)',
          surface: 'var(--ea-surface)',
          'surface-lowest': 'var(--ea-surface-container-lowest)',
          'surface-low': 'var(--ea-surface-container-low)',
          'surface-container': 'var(--ea-surface-container)',
          'surface-high': 'var(--ea-surface-container-high)',
          'surface-highest': 'var(--ea-surface-container-highest)',
          'on-surface': 'var(--ea-on-surface)',
          'on-surface-variant': 'var(--ea-on-surface-variant)',
          outline: 'var(--ea-outline)',
          'outline-variant': 'var(--ea-outline-variant)',
        },
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        sans: ['"Instrument Sans"', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"Spline Sans Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      spacing: {
        section: '40px',
        'page-margin': '24px',
        sidebar: '256px',
        'sidebar-collapsed': '72px',
      },
      borderRadius: {
        sm: '6px',
        DEFAULT: '8px',
        md: '12px',
        lg: '16px',
        xl: '20px',
        full: '9999px',
      },
      boxShadow: {
        card: 'var(--ea-shadow-card)',
        elevated: 'var(--ea-shadow-elevated)',
        drawer: 'var(--ea-shadow-drawer)',
      },
      transitionDuration: {
        state: '120ms',
        enter: '220ms',
        exit: '150ms',
      },
      transitionTimingFunction: {
        enter: 'cubic-bezier(0.2, 0, 0, 1)',
        exit: 'cubic-bezier(0.3, 0, 1, 1)',
      },
    },
  },
  plugins: [],
};
