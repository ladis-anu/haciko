import type { Config } from 'tailwindcss'

export default {
  content: [
    './components/**/*.{js,vue,ts}',
    './layouts/**/*.vue',
    './pages/**/*.vue',
    './plugins/**/*.{js,ts}',
    './nuxt.config.{js,ts}',
    './app.vue',
  ],
  theme: {
    extend: {
      colors: {
        tussock: {
          '50': '#f9f6ed',
          '100': '#f2e9cf',
          '200': '#F1E4D3', // This is an example value, adjust as needed
          '300': '#d7b46d',
          '400': '#d0a458',
          '500': '#bb8537',
          '600': '#a1682d',
          '700': '#814d27',
          '800': '#6c4127',
          '900': '#5d3726',
          '950': '#361c12',
        },
      },
    },
  },
  plugins: [],
} satisfies Config