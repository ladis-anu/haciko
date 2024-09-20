<template>
    <header class="bg-tussock-800 text-tussock-50">
        <nav class="max-w-7xl mx-auto py-4 px-4 sm:px-6 lg:px-8">
            <div class="flex justify-between items-center">
                <NuxtLink to="/" class="font-bold text-xl text-tussock-50">Pet Finder</NuxtLink>
                <div class="flex items-center space-x-4">
                    <NuxtLink to="/" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">Home</NuxtLink>
                    <NuxtLink to="/lost" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">Lost Animals</NuxtLink>
                    <NuxtLink to="/found" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">Found Animals</NuxtLink>
                    <NuxtLink to="/report" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">Report</NuxtLink>
                    <template v-if="isLoggedIn">
                        <NuxtLink :to="`/dashboard`" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">{{ userMeta.email }}</NuxtLink>
                        <button @click="logout" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">Logout</button>
                    </template>
                    <template v-else>
                        <NuxtLink to="/login" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">Login</NuxtLink>
                        <NuxtLink to="/register" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">Register</NuxtLink>
                    </template>
                </div>
            </div>
        </nav>
    </header>
</template>

<script setup lang="ts">
const supabase = useSupabaseClient();
const { isLoggedIn, userMeta } = useUser();
const router = useRouter();

console.log(isLoggedIn.value, 'isLoggedIn');

const logout = async () => {
    await supabase.auth.signOut();
    router.push('/');
};
</script>
