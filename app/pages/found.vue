<template>
    <div>
        <h1 class="text-3xl font-bold mb-6">Found Animals</h1>
        <div v-if="loading" class="text-center">Loading...</div>
        <div v-else-if="error" class="text-center text-red-600">{{ error }}</div>
        <div v-else-if="foundAnimals.length === 0" class="text-center">No found animals reported.</div>
        <div v-else class="grid gap-4 md:grid-cols-3">
            <AnimalCard v-for="animal in foundAnimals" :key="animal.id" :animal="animal" />
        </div>
    </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useSupabaseClient } from '#imports';
import AnimalCard from '~/components/AnimalCard.vue';

const supabase = useSupabaseClient();
const foundAnimals = ref([]);
const loading = ref(true);
const error = ref(null);

onMounted(async () => {
    try {
        const { data, error: fetchError } = await supabase.from('animal').select('*').eq('event_type', 'found');

        if (fetchError) throw fetchError;
        foundAnimals.value = data || [];
    } catch (e) {
        console.error('Error fetching found animals:', e);
        error.value = 'Failed to load found animals. Please try again later.';
    } finally {
        loading.value = false;
    }
});
</script>
