import { createServerClient } from '@supabase/ssr';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

const SUPPORTED_LOCALES = ['cs', 'en'] as const;
type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

function isSupportedLocale(value: unknown): value is SupportedLocale {
  return typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

function hasFileExtension(pathname: string): boolean {
  return /\.[a-zA-Z0-9]+$/.test(pathname);
}

function getLocaleFromPathname(pathname: string): SupportedLocale | null {
  const maybe = pathname.split('/')[1];
  if (isSupportedLocale(maybe)) return maybe;
  return null;
}

function pickLocaleFromAcceptLanguage(headerValue: string | null): SupportedLocale {
  if (!headerValue) return 'cs';
  // Very small negotiation: prefer exact 'cs'/'en' matches in priority order.
  const lower = headerValue.toLowerCase();
  if (lower.includes('cs')) return 'cs';
  if (lower.includes('en')) return 'en';
  return 'cs';
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Don't run on Next internals, API routes, or static files.
  if (pathname.startsWith('/_next') || pathname.startsWith('/api') || hasFileExtension(pathname)) {
    return NextResponse.next();
  }

  const localeInPath = getLocaleFromPathname(pathname);
  const cookieLocale = request.cookies.get('NEXT_LOCALE')?.value;
  const locale: SupportedLocale =
    localeInPath ??
    (isSupportedLocale(cookieLocale)
      ? cookieLocale
      : pickLocaleFromAcceptLanguage(request.headers.get('accept-language')));

  // Rewrite non-prefixed routes to an internal /{locale}/... route.
  const response =
    localeInPath === null
      ? NextResponse.rewrite(new URL(`/${locale}${pathname}${search}`, request.url))
      : NextResponse.next();

  // Supabase: refresh auth cookies if credentials are configured.
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_KEY ?? '';
  if (supabaseUrl && supabaseAnonKey) {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    await supabase.auth.getUser();
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next|api|.*\\..*).*)'],
};
