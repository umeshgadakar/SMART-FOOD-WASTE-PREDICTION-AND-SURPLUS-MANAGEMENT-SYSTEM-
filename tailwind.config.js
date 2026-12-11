/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"DM Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
      },
      colors: {
        maroon: {
          DEFAULT: 'var(--fp-maroon)',
          hover: 'var(--fp-maroon-hover)',
          heading: 'var(--fp-heading)',
        },
        cream: {
          DEFAULT: 'var(--fp-cream)',
          card: 'var(--fp-card)',
          soft: 'var(--fp-card-soft)',
        },
        blush: 'var(--fp-blush)',
        copper: 'var(--fp-copper)',
        ink: {
          DEFAULT: 'var(--fp-body)',
          muted: 'var(--fp-muted)',
        },
        status: {
          fresh: 'var(--fp-fresh)',
          soon: 'var(--fp-soon)',
          expired: 'var(--fp-expired)',
        },
        chart: {
          maroon: 'var(--fp-chart-maroon)',
          copper: 'var(--fp-chart-copper)',
          sage: 'var(--fp-chart-sage)',
          blush: 'var(--fp-chart-blush)',
          plum: 'var(--fp-chart-plum)',
        },
        brand: {
          50: '#FDF1EA',
          100: '#F6D5D0',
          200: '#EBBAB3',
          300: '#D99992',
          400: '#B56377',
          500: '#8C2447',
          600: '#7A2B4B',
          700: '#5E1F39',
          800: '#4A182D',
          900: '#381222',
          950: '#270C17',
        },
        warm: {
          50: '#FDF6EC',
          100: '#FAECD4',
          200: '#F2D5A5',
          300: '#E5B870',
          400: '#D9942B',
          500: '#C9915F',
          600: '#B57B48',
          700: '#8F5E34',
        },
        surface: {
          light: '#FDF1EA',
          card: '#FFF9F5',
          dark: '#1E1218',
          darkCard: '#2A1A22',
          darkElevated: '#36222C',
        },
      },
      boxShadow: {
        soft: '0 1px 2px rgba(122, 43, 75, 0.06), 0 8px 24px rgba(122, 43, 75, 0.06)',
        card: '0 4px 8px rgba(122, 43, 75, 0.08), 0 14px 32px rgba(122, 43, 75, 0.10)',
        glow: '0 0 0 4px rgba(246, 213, 208, 0.75)',
      },
      animation: {
        'fade-up': 'fadeUp 0.5s cubic-bezier(0.22, 1, 0.36, 1) both',
        shimmer: 'creamShimmer 1.8s infinite linear',
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        creamShimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
    },
  },
  plugins: [],
};
