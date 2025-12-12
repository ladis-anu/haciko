import { defineNuxtConfig } from 'nuxt/config';

export default defineNuxtConfig({
    modules: ['@nuxtjs/tailwindcss', '@pinia/nuxt', '@nuxtjs/supabase', 'nuxt-svgo', '@nuxtjs/i18n', 'shadcn-nuxt'],

    imports: {
        dirs: ['composables'],
        dirsScanOptions: {
            types: false,
        },
    },

    shadcn: {
        prefix: '',
        componentDir: './app/components/ui',
    },

    build: {
        transpile: ['radix-vue', 'reka-ui', 'lucide-vue-next'],
    },

    vite: {
        optimizeDeps: {
            include: ['radix-vue', 'reka-ui', 'lucide-vue-next', 'class-variance-authority', 'clsx', 'tailwind-merge', '@supabase/supabase-js'],
        },
        build: {
            commonjsOptions: {
                transformMixedEsModules: true,
            },
        },
    },

    /* Disable page and layout transitions */
    /*
    app: {
        pageTransition: { name: 'page', mode: 'out-in' },
        layoutTransition: { name: 'layout', mode: 'out-in' },
    },
    */

    nitro: {
        moduleSideEffects: ['punycode'],
    },

    hooks: {
        'builder:watch': (event, path) => {
            if (import.meta.env?.MODE !== 'production') {
                process.env.NODE_NO_WARNINGS = '1';
            }
        },
    },

    plugins: ['~/plugins/AnimalUtils.ts', '~/plugins/DateUtils.ts', '~/plugins/FileUtils.ts'],

    devtools: { enabled: true },

    svgo: {
        autoImportPath: './app/assets/svg/',
    },

    i18n: {
        vueI18n: './i18n.config.ts',
        defaultLocale: 'cs',
        strategy: 'no_prefix',
        locales: [
            { code: 'cs', name: 'Čeština' },
            { code: 'en', name: 'English' },
        ],
        detectBrowserLanguage: {
            useCookie: true,
            cookieKey: 'i18n_redirected',
            fallbackLocale: 'cs',
        },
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

    compatibilityDate: '2025-07-15',
});
