'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Menu } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  navigationMenuTriggerStyle,
} from '@/components/ui/navigation-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

interface UserSummary {
  email: string | null;
}

function setLocaleCookie(locale: string) {
  // next-intl uses NEXT_LOCALE cookie when localePrefix='never'
  // oxlint-disable-next-line unicorn/no-document-cookie
  document.cookie = `NEXT_LOCALE=${encodeURIComponent(locale)}; Path=/; SameSite=Lax; Max-Age=31536000`;
}

function stripLocalePrefix(pathname: string): string {
  // If user ever lands on /cs/... or /en/..., switcher should still work.
  return pathname.replace(/^\/(cs|en)(\/|$)/, '/');
}

function withLocale(locale: string, href: string): string {
  const normalized = href === '/' ? '' : href;
  return `/${locale}${normalized}`;
}

export function MainNav() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const mobileMenuRef = useRef<HTMLDetailsElement | null>(null);

  const [user, setUser] = useState<UserSummary | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const links = useMemo(
    () => [
      { href: '/lost', label: t('nav.lost') },
      { href: '/found', label: t('nav.found') },
      { href: '/report', label: t('nav.report') },
    ],
    [t],
  );
  const topBarLinks = useMemo(() => [{ href: '/rescue-stations', label: t('nav.rescueStations') }], [t]);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      return;
    }

    let cancelled = false;
    void supabase.auth.getUser().then(({ data }) => {
      if (cancelled) {
        return;
      }
      setUser({ email: data.user?.email ?? null });
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser({ email: session?.user?.email ?? null });
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  const closeMobileMenu = () => {
    mobileMenuRef.current?.removeAttribute('open');
  };

  const onLocaleChange = (value: string) => {
    if (value === locale) {
      return;
    }
    setLocaleCookie(value);
    const pathname = stripLocalePrefix(window.location.pathname);
    router.push(`/${value}${pathname}${window.location.search}`);
    closeMobileMenu();
  };

  const logout = async () => {
    if (isLoggingOut) {
      return;
    }
    setIsLoggingOut(true);
    setLogoutError(null);

    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        throw new Error('Supabase not configured');
      }
      const { error } = await supabase.auth.signOut();
      if (error) {
        throw error;
      }
      router.push(withLocale(locale, '/'));
      router.refresh();
      closeMobileMenu();
    } catch (error) {
      console.error('Failed to sign out', error);
      setLogoutError(t('auth.logoutFailed'));
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <header className="bg-header">
      <div className="border-b border-border/70 bg-header/70">
        <nav
          className="mx-auto w-full max-w-7xl px-4 py-1.5 text-xs sm:px-6 sm:text-sm lg:px-8"
          aria-label={t('nav.topBar')}>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {topBarLinks.map((link) => (
              <Link key={link.href} href={withLocale(locale, link.href)} className="font-medium hover:underline">
                {link.label}
              </Link>
            ))}
          </div>
        </nav>
      </div>
      <nav
        className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-2 sm:px-6 lg:px-8"
        aria-label={t('a11y.mainNavigation')}>
        <Link href={withLocale(locale, '/')} className="flex items-center">
          <Image
            src="/logo.png"
            alt="Haciko"
            width={200}
            height={60}
            className="h-auto max-h-[60px] w-auto object-contain"
            priority
          />
        </Link>

        <NavigationMenu className="hidden md:flex">
          <NavigationMenuList>
            {links.map((l) => (
              <NavigationMenuItem key={l.href}>
                <NavigationMenuLink asChild className={navigationMenuTriggerStyle()}>
                  <Link href={withLocale(locale, l.href)}>{l.label}</Link>
                </NavigationMenuLink>
              </NavigationMenuItem>
            ))}
          </NavigationMenuList>
        </NavigationMenu>

        <div className="hidden items-center gap-3 md:flex">
          <Select value={locale} onValueChange={onLocaleChange}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder={t('nav.language')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="cs">{t('locales.cs')}</SelectItem>
              <SelectItem value="en">{t('locales.en')}</SelectItem>
            </SelectContent>
          </Select>

          <ThemeSwitcher />

          {user?.email ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="max-w-[220px] truncate" title={user.email ?? undefined}>
                  {user.email}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem asChild>
                  <Link href={withLocale(locale, '/dashboard')}>{t('nav.dashboard')}</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={(event) => {
                    event.preventDefault();
                    void logout();
                  }}
                  disabled={isLoggingOut}>
                  {isLoggingOut ? t('auth.loggingOut') : t('auth.logout')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button asChild variant="ghost">
              <Link href={withLocale(locale, '/login')}>{t('auth.login')}</Link>
            </Button>
          )}
        </div>

        <details ref={mobileMenuRef} className="relative md:hidden">
          <summary
            className="inline-flex h-10 w-10 list-none items-center justify-center rounded-md text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background [&::-webkit-details-marker]:hidden"
            aria-label={t('nav.openMenu')}>
            <Menu className="h-5 w-5" />
          </summary>

          <div className="absolute right-0 top-full z-50 mt-2 w-[min(18rem,calc(100vw-2rem))] rounded-lg border bg-background p-3 shadow-lg">
            <div className="space-y-1">
              {links.map((l) => (
                <Link
                  key={l.href}
                  href={withLocale(locale, l.href)}
                  className="block rounded-md px-3 py-2 text-sm bg-header hover:bg-accent"
                  onClick={closeMobileMenu}>
                  {l.label}
                </Link>
              ))}
            </div>

            <div className="mt-3 border-t pt-3">
              <div className="text-xs font-medium text-muted-foreground">{t('nav.language')}</div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <Select value={locale} onValueChange={onLocaleChange}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={t('nav.language')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cs">{t('locales.cs')}</SelectItem>
                    <SelectItem value="en">{t('locales.en')}</SelectItem>
                  </SelectContent>
                </Select>
                <ThemeSwitcher />
              </div>
            </div>

            <div className="mt-3 border-t pt-3">
              {user?.email ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="w-full justify-start" title={user.email ?? undefined}>
                      <span className="max-w-full truncate">{user.email}</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuItem asChild>
                      <Link href={withLocale(locale, '/dashboard')} onClick={closeMobileMenu}>
                        {t('nav.dashboard')}
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={(event) => {
                        event.preventDefault();
                        void logout();
                      }}
                      disabled={isLoggingOut}>
                      {isLoggingOut ? t('auth.loggingOut') : t('auth.logout')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <div className="flex flex-col gap-2">
                  <Button asChild variant="ghost" className="justify-start" onClick={closeMobileMenu}>
                    <Link href={withLocale(locale, '/login')}>{t('auth.login')}</Link>
                  </Button>
                </div>
              )}
            </div>
          </div>
        </details>
      </nav>
      {logoutError ? (
        <p className="mx-auto w-full max-w-7xl px-4 pb-4 text-sm text-rose-500 sm:px-6 lg:px-8">{logoutError}</p>
      ) : null}
    </header>
  );
}
