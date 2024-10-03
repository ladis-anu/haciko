<template>
    <div v-if="animal" class="max-w-2xl mx-auto mt-8">
        <h1 class="text-3xl font-bold mb-4">{{ animal.name }}</h1>
        <img :src="$animalUtils.animalPhoto(animal)" :alt="animal.name" class="w-full aspect-[2/1] object-cover rounded-lg mb-4" />
        <div class="bg-white shadow rounded-lg p-6">
            <p><strong>Type:</strong> {{ animal.animal_type }}</p>
            <p><strong>Status:</strong> {{ animal.event_type }}</p>
            <p><strong>Last Seen:</strong> {{ $dateUtils.formatDate(animal.last_seen) }}</p>
            <!-- Add more details as needed -->
        </div>
        <div class="mt-4">
            <button :class="['px-4 py-2 rounded text-white text-sm font-medium', animal.status === 'Lost' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-green-600 hover:bg-green-700']" @click="handleAction">
                {{ animal.status === 'Lost' ? 'Report Found' : 'Claim Pet' }}
            </button>
        </div>

        <div>
            <div>DEBUG</div>
            <pre>{{ animal }}</pre>
        </div>
    </div>
    <div v-else-if="loading" class="text-center mt-8">Loading...</div>
    <div v-else class="text-center mt-8 text-red-600">Animal not found</div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRoute } from 'vue-router';
const { $animalUtils, $dateUtils } = useNuxtApp();

const route = useRoute();
const supabase = useSupabaseClient();

const animal = ref(null);
const loading = ref(true);

console.log(route.params);

onMounted(async () => {
    const { data, error } = await supabase.from('animal').select('*').eq('id', route.params.id).single();

    if (error) {
        console.error('Error fetching animal:', error);
    } else {
        animal.value = data;
    }
    loading.value = false;
});

function handleAction() {
    // Implement the action logic here (e.g., reporting found or claiming pet)
    console.log(`${animal.value.status === 'Lost' ? 'Reporting found' : 'Claiming'} animal with ID: ${animal.value.id}`);
}
</script>
