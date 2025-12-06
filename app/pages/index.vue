<template>
    <div>
        <h1 class="text-3xl font-bold mb-6">Welcome to Pet Finder</h1>
        <div class="grid gap-6 md:grid-cols-3 mb-12">
            <div v-for="card in cards" :key="card.title" class="bg-white shadow rounded-lg p-6">
                <h2 class="text-xl font-semibold mb-2">{{ card.title }}</h2>
                <p class="text-sm text-gray-600 mb-4">{{ card.subtitle }}</p>
                <p class="mb-4">{{ card.description }}</p>
                <button @click="card.action" class="w-full bg-amber-950 text-white px-4 py-2 rounded hover:bg-amber-900 transition duration-200">
                    {{ card.actionText }}
                </button>
            </div>
        </div>

        <div class="mb-12">
            <div class="flex justify-between items-center mb-4">
                <h2 class="text-2xl font-bold">Recently Lost Animals</h2>
                <NuxtLink to="/lost" class="text-amber-950 hover:text-amber-900 transition duration-200">See all lost animals</NuxtLink>
            </div>
            <div class="grid gap-4 md:grid-cols-3">
                <AnimalCard v-for="animal in recentLostAnimals" :key="animal.id" :animal="animal" />
            </div>
        </div>

        <div>
            <div class="flex justify-between items-center mb-4">
                <h2 class="text-2xl font-bold">Recently Found Animals</h2>
                <NuxtLink to="/found" class="text-amber-950 hover:text-amber-900 transition duration-200">See all found animals</NuxtLink>
            </div>
            <div class="grid gap-4 md:grid-cols-3">
                <AnimalCard v-for="animal in recentFoundAnimals" :key="animal.id" :animal="animal" />
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';

const router = useRouter();
const supabase = useSupabaseClient();

const cards = [
    {
        title: 'Report a Lost Pet',
        subtitle: 'Help find your lost companion',
        description: 'Submit a report for your lost pet and increase the chances of finding them.',
        actionText: 'Report Lost',
        action: () => router.push('/report?type=lost'),
    },
    {
        title: 'Report a Found Pet',
        subtitle: 'Help reunite a pet with their owner',
        description: "Submit a report for a pet you've found to help reunite them with their family.",
        actionText: 'Report Found',
        action: () => router.push('/report?type=found'),
    },
    {
        title: 'Browse Lost & Found',
        subtitle: 'View recent reports',
        description: 'Browse through recent lost and found pet reports in your area.',
        actionText: 'Browse Reports',
        action: () => router.push('/browse'),
    },
];

const recentLostAnimals = ref([]);
const recentFoundAnimals = ref([]);

onMounted(async () => {
    try {
        const { data: lostData, error: lostError } = await supabase.from('animal').select('*').eq('event_type', 'lost').order('created', { ascending: false }).limit(3);

        if (lostError) throw lostError;
        recentLostAnimals.value = lostData;

        const { data: foundData, error: foundError } = await supabase.from('animal').select('*').eq('event_type', 'found').order('created', { ascending: false }).limit(3);

        if (foundError) throw foundError;
        recentFoundAnimals.value = foundData;
    } catch (error) {
        console.error('Error fetching recent animals:', error);
    }
});
</script>
