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
                <template v-if="isLoggedIn">
                    <Button as-child v-if="userEmail" variant="ghost" class="truncate max-w-[160px]" :title="userEmail">
                        <NuxtLink to="/dashboard">
                            {{ userEmail }}
                        </NuxtLink>
                    </Button>
                    <Button variant="ghost" :disabled="isLoggingOut" @click="logout">
                        {{ isLoggingOut ? 'Logging out…' : 'Logout' }}
                    </Button>
                </template>
                <template v-else>
                    <Button as-child variant="ghost">
                        <NuxtLink to="/login">
                            Login
                        </NuxtLink>
                    </Button>
                    <Button as-child>
                        <NuxtLink to="/register">
                            Register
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

interface NavLink {
    label: string;
    to: string;
}

const supabase = useSupabaseClient();
const { isLoggedIn, userMeta } = useUser();

const navLinks: NavLink[] = [
    { label: 'Home', to: '/' },
    { label: 'Lost Animals', to: '/lost' },
    { label: 'Found Animals', to: '/found' },
    { label: 'Report', to: '/report' },
];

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
        logoutError.value = 'Failed to sign out. Please try again.';
    } finally {
        isLoggingOut.value = false;
    }
};
</script>
