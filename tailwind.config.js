/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Cairo', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: {
          50: '#f7f7f8', 100: '#eeeef1', 200: '#d9d9e0', 300: '#b9b9c6',
          400: '#8d8da1', 500: '#6b6b80', 600: '#545467', 700: '#3f3f4e',
          800: '#26262f', 900: '#17171d', 950: '#0d0d11',
        },
        ember: {
          50: '#fff8ed', 100: '#ffefd4', 200: '#ffdba8', 300: '#ffc071',
          400: '#ff9c38', 500: '#fe7d12', 600: '#ef6108', 700: '#c64809',
          800: '#9d390f', 900: '#7e3110',
        },
        sage: { 400: '#4fbf8b', 500: '#34a974', 600: '#268a5d' },
      },
      boxShadow: {
        card: '0 1px 2px rgba(23,23,29,.04), 0 8px 24px -12px rgba(23,23,29,.18)',
        pop: '0 20px 60px -20px rgba(23,23,29,.35)',
      },
    },
  },
  plugins: [],
};
