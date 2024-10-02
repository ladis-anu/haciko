<template>
    <div class="bg-white shadow-md rounded-lg p-4">
        <NuxtLink :to="`/animal/${animal.id}`">
            <img :src="getAnimalPhoto(animal.animal_type)" :alt="animal.name" class="w-full h-48 object-cover rounded-md mb-2 cursor-pointer" />
            <h2 class="text-xl font-semibold mb-2 cursor-pointer">{{ animal.name }}</h2>
        </NuxtLink>
        <p class="text-gray-600 mb-2">{{ animal.animal_type }} - {{ animal.event_type }}</p>
        <p class="text-sm text-gray-500 mb-2">Last seen: {{ formatDate(animal.last_seen) }}</p>
        <div class="flex justify-between items-center">
            <button :class="['px-4 py-2 rounded text-white text-sm font-medium', animal.status === 'Lost' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-green-600 hover:bg-green-700']" @click="handleAction">
                {{ animal.status === 'Lost' ? 'Report Found' : 'Claim Pet' }}
            </button>
            <NuxtLink :to="`/animal/${animal.id}`">
                <button class="px-4 py-2 rounded border border-amber-600 text-amber-600 hover:bg-amber-50 text-sm font-medium">View Details</button>
            </NuxtLink>
        </div>
    </div>
</template>

<script setup lang="ts">
import type { AnimalDetail } from '@/types';

const props = defineProps<{
    animal: AnimalDetail;
}>();

function getAnimalPhoto(type: string): string {
    const size = '320/240';
    switch (type.toLowerCase()) {
        case 'dog':
            return `https://loremflickr.com/${size}/dog`;
        case 'cat':
            return `https://loremflickr.com/${size}/cat`;
        case 'bird':
            return `https://loremflickr.com/${size}/bird`;
        default:
            return `https://loremflickr.com/${size}/animal`;
    }
}

function formatDate(dateString: string): string {
    return new Date(dateString).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
    });
}

function handleAction() {
    console.log(`${props.animal.status === 'Lost' ? 'Reporting found' : 'Claiming'} animal with ID: ${props.animal.id}`);
}
</script>
