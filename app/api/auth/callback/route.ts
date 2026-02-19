import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

function getRequestOrigin(request: NextRequest): string {
  // On Vercel/behind proxies, request.url may be an internal localhost URL.
  // Prefer forwarded headers to construct the public origin for redirects.
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost ?? request.headers.get('host')?.split(',')[0]?.trim();

  if (host) {
    const proto = forwardedProto ?? 'https';
    return `${proto}://${host}`;
  }

  return new URL(request.url).origin;
}

function getSupabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  // Support both names during migration.
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_KEY ?? '';
  return { anonKey, url };
}

function getSafeNextPath(nextParam: string | null): string {
  if (!nextParam || !nextParam.startsWith('/') || nextParam.startsWith('//')) {
    return '/';
  }

  return nextParam;
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const { searchParams } = requestUrl;
  const origin = getRequestOrigin(request);
  const code = searchParams.get('code');
  const error = searchParams.get('error');
  const errorDescription = searchParams.get('error_description');
  const nextParam = searchParams.get('next');
  // Prevent open redirects: only allow in-origin paths and reject protocol-relative targets.
  const next = getSafeNextPath(nextParam);

  if (error) {
    const redirectUrl = new URL(next, origin);
    redirectUrl.searchParams.set('error', errorDescription || error);
    return NextResponse.redirect(redirectUrl);
  }

  const redirectUrl = new URL(next, origin);
  const response = NextResponse.redirect(redirectUrl);

  // Exchange the OAuth code for a session and persist it into cookies on the redirect response.
  if (code) {
    try {
      const { url, anonKey } = getSupabaseEnv();
      if (!url || !anonKey) {
        redirectUrl.searchParams.set('error', 'Supabase not configured');
        return NextResponse.redirect(redirectUrl);
      }

      const supabase = createServerClient(url, anonKey, {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          },
        },
      });

      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
      if (exchangeError) {
        redirectUrl.searchParams.set('error', exchangeError.message);
        return NextResponse.redirect(redirectUrl);
      }
    } catch (caughtError) {
      console.error('OAuth callback error:', caughtError);
      redirectUrl.searchParams.set('error', 'Failed to create session');
      return NextResponse.redirect(redirectUrl);
    }
  }

  return response;
}
