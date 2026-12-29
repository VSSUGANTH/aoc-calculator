/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        aoc: {
          bg: 'rgb(var(--aoc-bg) / <alpha-value>)',
          surface: 'rgb(var(--aoc-surface) / <alpha-value>)',
          surface2: 'rgb(var(--aoc-surface-2) / <alpha-value>)',
          border: 'rgb(var(--aoc-border) / <alpha-value>)',
          text: 'rgb(var(--aoc-text) / <alpha-value>)',
          muted: 'rgb(var(--aoc-muted) / <alpha-value>)',
          gold: 'rgb(var(--aoc-gold) / <alpha-value>)',
          'bg-light': '#FAF8F4',
          'surface-light': '#FFFFFF',
          'border-light': '#E2DDD2',
          'gold-light': '#B47814',
          'muted-light': '#78716C',
          'bg-dark': '#12110F',
          'surface-dark': '#1C1A17',
          'border-dark': '#3A352D',
          'gold-dark': '#D9A64A',
          'muted-dark': '#A8A298',
          call: '#dc2626',
          'call-deep': '#b91c1c',
          put: '#16a34a',
          'put-deep': '#15803d',
          amber: '#eab308',
        },
      },
    },
  },
  plugins: [],
};
