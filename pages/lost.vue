<template>
    <div>
        <h1 class="text-3xl font-bold mb-6">Lost Animals</h1>
        <div v-if="loading" class="text-center">Loading...</div>
        <div v-else-if="error" class="text-center text-red-600">{{ error }}</div>
        <div v-else-if="lostAnimals.length === 0" class="text-center">No lost animals found.</div>
        <div v-else class="grid gap-4 md:grid-cols-3">
            <AnimalCard v-for="animal in lostAnimals" :key="animal.id" :animal="animal" />
        </div>
    </div>
</template>

<script setup>
import { ref, onMounted, watch } from 'vue';
import { useSupabaseClient, useRoute } from '#imports';
import AnimalCard from '~/components/AnimalCard.vue';

const supabase = useSupabaseClient();
const route = useRoute();
const lostAnimals = ref([]);
const loading = ref(true);
const error = ref(null);

async function fetchLostAnimals() {
    try {
        const { data, error: fetchError } = await supabase.from('animal').select('*').eq('event_type', 'lost');

        if (fetchError) throw fetchError;
        lostAnimals.value = data || [];
    } catch (e) {
        console.error('Error fetching lost animals:', e);
        error.value = 'Failed to load lost animals. Please try again later.';
    } finally {
        loading.value = false;
    }
}

onMounted(fetchLostAnimals);

// Refetch data when route changes
watch(() => route.fullPath, fetchLostAnimals);
</script>
