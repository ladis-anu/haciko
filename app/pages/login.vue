<template>
    <div class="max-w-md mx-auto mt-10">
        <h1 class="text-2xl font-bold mb-5">{{ $t('pages.login.title') }}</h1>
        <form @submit.prevent="login" class="space-y-4">
            <div>
                <label for="email" class="block mb-1">{{ $t('auth.email') }}</label>
                <input v-model="email" type="email" id="email" required class="w-full p-2 border rounded" />
            </div>
            <div>
                <label for="password" class="block mb-1">{{ $t('auth.password') }}</label>
                <input v-model="password" type="password" id="password" required class="w-full p-2 border rounded" />
            </div>
            <button type="submit" class="w-full bg-amber-950 text-white p-2 rounded hover:bg-amber-900">{{ $t('pages.login.submit') }}</button>
        </form>
        <p v-if="errorMessage" class="mt-4 text-red-600">{{ errorMessage }}</p>
    </div>
</template>

<script setup lang="ts">
const supabase = useSupabaseClient();
const router = useRouter();

const { t } = useI18n();

const email = ref('');
const password = ref('');
const errorMessage = ref('');

const login = async () => {
    try {
        const { error } = await supabase.auth.signInWithPassword({
            email: email.value,
            password: password.value,
        });
        if (error) {
            throw error;
        }
        router.push('/');
    } catch (error) {
        console.error('Login failed:', error instanceof Error ? error.message : String(error));
        errorMessage.value = error instanceof Error ? error.message : t('pages.login.unknownError');
    }
};
</script>
