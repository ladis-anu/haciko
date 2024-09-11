import { defineNuxtConfig } from 'nuxt/config';

export default defineNuxtConfig({
    modules: ['@nuxtjs/tailwindcss', '@pinia/nuxt', '@nuxtjs/supabase'],
    supabase: {
        url: process.env.NUXT_PUBLIC_SUPABASE_URL,
        key: process.env.NUXT_PUBLIC_SUPABASE_KEY,
        redirectOptions: {
            login: '/login',
            callback: '/confirm',
            exclude: ['/', '/register', '/lost', '/found'],
        },
    },
    runtimeConfig: {
        public: {
            SUPABASE_URL: process.env.NUXT_PUBLIC_SUPABASE_URL,
            SUPABASE_KEY: process.env.NUXT_PUBLIC_SUPABASE_KEY,
        },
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
});
