import { defineNuxtConfig } from 'nuxt/config';

export default defineNuxtConfig({
    modules: ['@nuxtjs/tailwindcss', '@pinia/nuxt', '@nuxtjs/supabase', 'nuxt-svgo', '@nuxtjs/i18n', 'shadcn-nuxt'],

    /* Disable page and layout transitions */
    /*
    app: {
        pageTransition: { name: 'page', mode: 'out-in' },
        layoutTransition: { name: 'layout', mode: 'out-in' },
    },
    */

    nitro: {
        moduleSideEffects: ['punycode']
    },

    hooks: {
        'builder:watch': (event, path) => {
            if (import.meta.env?.MODE !== 'production') {
                process.env.NODE_NO_WARNINGS = '1';
            }
        }
    },

    plugins: ['~/plugins/AnimalUtils.ts', '~/plugins/DateUtils.ts', '~/plugins/FileUtils.ts'],

    devtools: { enabled: true },

    svgo: {
        autoImportPath: './app/assets/svg/',
    },

    i18n: {
        vueI18n: './i18n/i18n.config.ts',
        defaultLocale: 'cs',
    },

    supabase: {
        url: process.env.NUXT_PUBLIC_SUPABASE_URL,
        key: process.env.NUXT_PUBLIC_SUPABASE_KEY,
        redirectOptions: {
            login: '/login',
            callback: '/confirm',
            exclude: ['*'], // middleware will handle that ;)
        },
    },

    runtimeConfig: {
        public: {},
    },

    css: ['~/assets/css/tailwind.css'],

    postcss: {
        plugins: {
            tailwindcss: {},
            autoprefixer: {},
        },
    },

    shadcn: {
        /**
         * Prefix for all the imported component.
         * @default "Ui"
         */
        prefix: '',
        /**
         * Directory that the component lives in.
         * Will respect the Nuxt aliases.
         * @link https://nuxt.com/docs/api/nuxt-config#alias
         * @default "@/components/ui"
         */
        componentDir: './app/components/ui'
    },

    compatibilityDate: '2025-07-15',
});
