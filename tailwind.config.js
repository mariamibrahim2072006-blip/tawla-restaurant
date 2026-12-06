/** @type {import('tailwindcss').Config} */
// Palette from the client's brand spec (section 1):
// burgundy #581C27 · warm cream #F8F3EA · charcoal #201C1A · muted gold #C6A36A · beige #E8DCCB
// The scales below are CSS variables so light and dark themes share one set of
// component classes: see src/index.css for the two variable blocks.
const v = (name) => `rgb(var(${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Cairo', 'system-ui', 'sans-serif'],
        display: ['Amiri', 'Cairo', 'serif'],
      },
      colors: {
        ink: {
          50: v('--ink-50'), 100: v('--ink-100'), 200: v('--ink-200'), 300: v('--ink-300'),
          400: v('--ink-400'), 500: v('--ink-500'), 600: v('--ink-600'), 700: v('--ink-700'),
          800: v('--ink-800'), 900: v('--ink-900'), 950: v('--ink-950'),
        },
        ember: {
          50: v('--ember-50'), 100: v('--ember-100'), 200: v('--ember-200'), 300: v('--ember-300'),
          400: v('--ember-400'), 500: v('--ember-500'), 600: v('--ember-600'), 700: v('--ember-700'),
          800: v('--ember-800'), 900: v('--ember-900'),
        },
        gold: {
          100: '#F3EADB', 200: '#E7D6B8', 300: '#DCC194', 400: '#C6A36A', 500: '#B08D53', 600: '#93743F',
        },
        surface: v('--surface'),
        bg: v('--bg'),
        sage: { 400: '#4fbf8b', 500: '#34a974', 600: '#268a5d' },
      },
      boxShadow: {
        card: '0 1px 2px rgba(32,28,26,.05), 0 10px 30px -18px rgba(32,28,26,.28)',
        pop: '0 24px 70px -24px rgba(32,28,26,.45)',
      },
      borderRadius: { xl: '0.875rem', '2xl': '1.125rem' },
    },
  },
  plugins: [],
};
