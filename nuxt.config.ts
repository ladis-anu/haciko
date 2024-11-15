import { defineNuxtConfig } from 'nuxt/config';

export default defineNuxtConfig({
    modules: ['@nuxtjs/tailwindcss', '@pinia/nuxt', '@nuxtjs/supabase', 'nuxt-svgo', '@nuxtjs/i18n'],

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
            if (process.env.NODE_ENV !== 'production') {
                process.env.NODE_NO_WARNINGS = '1';
            }
        }
    },

    plugins: ['~/plugins/AnimalUtils.ts', '~/plugins/DateUtils.ts', '~/plugins/FileUtils.ts'],

    devtools: { enabled: true },

    svgo: {
        autoImportPath: './assets/svg/',
    },

    i18n: {
        vueI18n: './locale/i18n.config.ts',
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

    build: {
        extend(config, { isDev, isClient }) {
            // Extend only webpack config for client-bundle
            if (isClient) {
                if (!config.resolve) config.resolve = {};
                if (!config.resolve.alias) config.resolve.alias = {};
                config.resolve.alias['vue$'] = 'vue/dist/vue.esm-bundler.js';
            }
        },
    },

    css: ['~/assets/css/tailwind.css'],

    postcss: {
        plugins: {
            tailwindcss: {},
            autoprefixer: {},
        },
    },

    compatibilityDate: '2024-09-29',
});
