# Pet Finder 🐾

A lost & found pet platform built with Nuxt 4, allowing users to report and search for lost or found animals in their area.

## Tech Stack

- **[Nuxt 4](https://nuxt.com/)** - Vue.js meta-framework
- **[Vue 3.5](https://vuejs.org/)** - Progressive JavaScript framework
- **[Tailwind CSS](https://tailwindcss.com/)** - Utility-first CSS framework
- **[Supabase](https://supabase.com/)** - Backend-as-a-Service (Auth & Database)
- **[Pinia](https://pinia.vuejs.org/)** - State management
- **[i18n](https://i18n.nuxtjs.org/)** - Internationalization

## Project Structure

```
├── app/                    # Frontend application code
│   ├── assets/            # Static assets (CSS, SVG)
│   ├── components/        # Vue components
│   ├── composables/       # Composition API utilities
│   ├── constants/         # Constants & form options
│   ├── layouts/           # Page layouts
│   ├── middleware/        # Route middleware (auth)
│   ├── pages/             # Application pages/routes
│   └── plugins/           # Nuxt plugins
├── server/                # Server-side API routes
├── types/                 # TypeScript type definitions
├── public/                # Static public files
└── i18n/                  # Internationalization config
```

## Setup

1. Copy `.env.example` to `.env` and configure your Supabase credentials:
   ```
   NUXT_PUBLIC_SUPABASE_URL=your_supabase_url
   NUXT_PUBLIC_SUPABASE_KEY=your_supabase_anon_key
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

## Development

Start the development server on `http://localhost:3000`:

```bash
npm run dev
```

## Production

Build for production:

```bash
npm run build
```

Preview production build:

```bash
npm run preview
```

## Features

- 🔐 User authentication (Supabase Auth)
- 📝 Report lost or found pets
- 🔍 Browse lost & found animals
- 📍 Location-based filtering
- 🖼️ Photo uploads
- 🌐 Multi-language support (Czech/English)

