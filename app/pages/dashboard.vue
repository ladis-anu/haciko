<template>
    <div>
        <h1 class="text-3xl font-bold mb-6">{{ $t('pages.dashboard.title') }}</h1>
        <div v-if="loading" class="text-center">{{ $t('common.loading') }}</div>
        <div v-else-if="error" class="text-center text-red-600">{{ error }}</div>
        <div v-else-if="userAnimals.length === 0" class="text-center">{{ $t('pages.dashboard.empty') }}</div>
        <div v-else class="grid gap-4 md:grid-cols-3">
            <AnimalCard v-for="animal in userAnimals" :key="animal.id" :animal="animal" />
        </div>
    </div>
</template>

<script setup>
definePageMeta({
    middleware: ['auth'],
});

import { ref, onMounted, watch } from 'vue';
import { useSupabaseClient, useRoute } from '#imports';
import AnimalCard from '~/components/AnimalCard.vue';

const { t } = useI18n();

const supabase = useSupabaseClient();
const { userMeta, isLoggedIn } = useUser();
const route = useRoute();

const userAnimals = ref([]);

const loading = ref(true);
const error = ref(null);

async function fetchUserAnimals() {
    try {
        const { data: userAnimalsData, error: fetchError } = await supabase.from('animal').select('*').eq('user_id', userMeta.id);

        if (fetchError) throw fetchError;
        userAnimals.value = userAnimalsData || [];
    } catch (e) {
        console.error('Error fetching user animals:', e);
        error.value = t('pages.dashboard.loadFailed');
    } finally {
        loading.value = false;
    }
}

onMounted(fetchUserAnimals);

// Refetch data when route changes (e.g., after form submission)
watch(() => route.fullPath, fetchUserAnimals);
</script>
