<template>
    <header class="bg-tussock-800 text-tussock-50">
        <nav class="max-w-7xl mx-auto py-4 px-4 sm:px-6 lg:px-8">
            <div class="flex justify-between items-center gap-8">
                <NuxtLink to="/" class="font-bold text-xl text-tussock-50">Haciko</NuxtLink>
                <div class="flex items-center gap-4">
                    <NuxtLink v-for="link in navLinks" :key="link.to" :to="link.to" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">
                        {{ link.label }}
                    </NuxtLink>
                    <template v-if="isLoggedIn">
                        <NuxtLink v-if="userEmail" to="/dashboard" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150 truncate max-w-[160px]" :title="userEmail">
                            {{ userEmail }}
                        </NuxtLink>
                        <button type="button" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150 disabled:opacity-50" :disabled="isLoggingOut" @click="logout">
                            {{ isLoggingOut ? 'Logging out…' : 'Logout' }}
                        </button>
                    </template>
                    <template v-else>
                        <NuxtLink to="/login" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">Login</NuxtLink>
                        <NuxtLink to="/register" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">Register</NuxtLink>
                    </template>
                </div>
            </div>
            <p v-if="logoutError" class="mt-2 text-sm text-rose-200">{{ logoutError }}</p>
        </nav>
    </header>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import type { Ref } from 'vue';

interface NavLink {
    label: string;
    to: string;
}

const supabase = useSupabaseClient();
const { isLoggedIn, userMeta } = useUser();

// biome-ignore lint/correctness/noUnusedVariables: template v-for uses navLinks
const navLinks: NavLink[] = [
    { label: 'Home', to: '/' },
    { label: 'Lost Animals', to: '/lost' },
    { label: 'Found Animals', to: '/found' },
    { label: 'Report', to: '/report' },
];

const isLoggingOut = ref(false);
const logoutError: Ref<string | null> = ref(null);
// biome-ignore lint/correctness/noUnusedVariables: template relies on this computed value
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
