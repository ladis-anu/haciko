<template>
    <header class="border-b">
        <nav class="container flex items-center justify-between py-4">
            <NuxtLink to="/" class="font-bold text-xl">Haciko</NuxtLink>

            <NavigationMenu>
                <NavigationMenuList>
                    <NavigationMenuItem v-for="link in navLinks" :key="link.to">
                        <NavigationMenuLink as-child>
                            <NuxtLink
                                :to="link.to"
                                :class="navigationMenuTriggerStyle()"
                            >
                                {{ link.label }}
                            </NuxtLink>
                        </NavigationMenuLink>
                    </NavigationMenuItem>
                </NavigationMenuList>
            </NavigationMenu>

            <div class="flex items-center gap-4">
                <Select :model-value="locale" @update:model-value="onLocaleChange">
                    <SelectTrigger class="w-[140px]">
                        <SelectValue :placeholder="$t('nav.language')" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem v-for="l in localeOptions" :key="l.code" :value="l.code">
                            {{ l.name }}
                        </SelectItem>
                    </SelectContent>
                </Select>
                <template v-if="isLoggedIn">
                    <Button as-child v-if="userEmail" variant="ghost" class="truncate max-w-[160px]" :title="userEmail">
                        <NuxtLink to="/dashboard">
                            {{ userEmail }}
                        </NuxtLink>
                    </Button>
                    <Button variant="ghost" :disabled="isLoggingOut" @click="logout">
                        {{ isLoggingOut ? $t('auth.loggingOut') : $t('auth.logout') }}
                    </Button>
                </template>
                <template v-else>
                    <Button as-child variant="ghost">
                        <NuxtLink to="/login">
                            {{ $t('auth.login') }}
                        </NuxtLink>
                    </Button>
                    <Button as-child>
                        <NuxtLink to="/register">
                            {{ $t('auth.register') }}
                        </NuxtLink>
                    </Button>
                </template>
            </div>
            <p v-if="logoutError" class="mt-2 text-sm text-rose-500">{{ logoutError }}</p>
        </nav>
    </header>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import type { Ref } from 'vue';
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  navigationMenuTriggerStyle,
} from '@/components/ui/navigation-menu'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface NavLink {
    label: string;
    to: string;
}

const supabase = useSupabaseClient();
const { isLoggedIn, userMeta } = useUser();

const { t, locale, locales, setLocale } = useI18n();

const localeOptions = computed(() => {
    const raw = (locales as unknown as { value?: unknown }).value ?? locales;
    if (Array.isArray(raw)) return raw as Array<{ code: string; name: string }>;
    return [];
});

const onLocaleChange = (value: unknown) => {
    if (typeof value !== 'string') return;
    void setLocale(value as 'cs' | 'en');
};

const navLinks = computed<NavLink[]>(() => [
    { label: t('nav.home'), to: '/' },
    { label: t('nav.lost'), to: '/lost' },
    { label: t('nav.found'), to: '/found' },
    { label: t('nav.report'), to: '/report' },
]);

const isLoggingOut = ref(false);
const logoutError: Ref<string | null> = ref(null);
const userEmail = computed(() => userMeta.value?.email ?? null);

const logout = async () => {
    if (isLoggingOut.value) return;

    isLoggingOut.value = true;
    logoutError.value = null;

    try {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;

        await navigateTo('/');
    } catch (error) {
        console.error('Failed to sign out', error);
        logoutError.value = t('auth.logoutFailed');
    } finally {
        isLoggingOut.value = false;
    }
};
</script>
