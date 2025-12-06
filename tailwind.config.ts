import type { Config } from 'tailwindcss'

export default {
  content: [
    './app/components/**/*.{js,vue,ts}',
    './app/layouts/**/*.vue',
    './app/pages/**/*.vue',
    './app/plugins/**/*.{js,ts}',
    './app/app.vue',
    './app/error.vue',
  ],
  theme: {
    extend: {
      colors: {
        tussock: {
          50: '#f9f6ed',
          100: '#f1e9d2',
          200: '#e4d3a7',
          300: '#d5b874',
          400: '#c79c4c',
          500: '#bd8737',
          600: '#a8702d',
          700: '#8b5728',
          800: '#734529',
          900: '#613b26',
          950: '#351d12',
        },
      },
    },
  },
  plugins: [],
} satisfies Config