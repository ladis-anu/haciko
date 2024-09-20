<template>
    <div>
        <h1 class="text-3xl font-bold mb-6">My Dashboard</h1>
        <div v-if="loading" class="text-center">Loading...</div>
        <div v-else-if="error" class="text-center text-red-600">{{ error }}</div>
        <div v-else-if="userAnimals.length === 0" class="text-center">You haven't reported any animals yet.</div>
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

const supabase = useSupabaseClient();
const route = useRoute();
const userAnimals = ref([]);
const loading = ref(true);
const error = ref(null);

async function fetchUserAnimals() {
    try {
        const {
            data: { user },
            error: userError,
        } = await supabase.auth.getUser();
        if (userError) throw userError;

        if (!user) {
            error.value = 'You must be logged in to view your dashboard';
            return;
        }

        const { data, error: fetchError } = await supabase.from('animals').select('*').eq('user_id', user.id);

        if (fetchError) throw fetchError;
        userAnimals.value = data || [];
    } catch (e) {
        console.error('Error fetching user animals:', e);
        error.value = 'Failed to load your reports. Please try again later.';
    } finally {
        loading.value = false;
    }
}

onMounted(fetchUserAnimals);

// Refetch data when route changes (e.g., after form submission)
watch(() => route.fullPath, fetchUserAnimals);
</script>
