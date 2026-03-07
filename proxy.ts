import { createServerClient } from '@supabase/ssr';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

import { buildInternalPath, buildLocalizedPath, parseLocalizedPath } from '@/lib/animal-routes';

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
  return isSupportedLocale(maybe) ? maybe : null;
}

function pickLocaleFromAcceptLanguage(headerValue: string | null): SupportedLocale {
  if (!headerValue) return 'cs';

  const lower = headerValue.toLowerCase();
  if (lower.includes('cs')) return 'cs';
  if (lower.includes('en')) return 'en';
  return 'cs';
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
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

  let response =
    localeInPath === null
      ? NextResponse.rewrite(new URL(`/${locale}${pathname}${search}`, request.url))
      : NextResponse.next();

  if (localeInPath !== null) {
    const parsedPath = parseLocalizedPath(pathname);
    if (parsedPath) {
      const canonicalLocalizedPath = buildLocalizedPath({
        locale: parsedPath.locale,
        params: parsedPath.params,
        route: parsedPath.route,
      });
      if (parsedPath.matchedAs === 'internal' && canonicalLocalizedPath !== pathname) {
        const url = request.nextUrl.clone();
        url.pathname = canonicalLocalizedPath;
        return NextResponse.redirect(url, 308);
      }

      const internalPath = buildInternalPath({
        locale: parsedPath.locale,
        params: parsedPath.params,
        route: parsedPath.route,
      });
      if (parsedPath.matchedAs === 'localized' && internalPath !== pathname) {
        response = NextResponse.rewrite(new URL(`${internalPath}${search}`, request.url));
      }
    }
  }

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
