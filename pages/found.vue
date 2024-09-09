<template>
  <div>
    <h1 class="text-3xl font-bold mb-6">Found Animals</h1>
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      <AnimalCard v-for="animal in foundAnimals" :key="animal.id" :animal="animal" />
    </div>
  </div>
</template>

<script setup lang="ts">
import AnimalCard from '~/components/AnimalCard.vue';

interface Animal {
  id: number;
  name: string;
  type: string;
  status: 'Lost' | 'Found';
  lastSeen: string;
  photoUrl: string;
}

// Mock data for found animals (replace with actual data fetching logic)
const foundAnimals: Animal[] = [
  { id: 2, name: 'Whiskers', type: 'Cat', status: 'Found', lastSeen: '2024-03-14', photoUrl: 'https://placehold.it/300x200?text=Whiskers' },
  { id: 5, name: 'Rocky', type: 'Dog', status: 'Found', lastSeen: '2024-03-17', photoUrl: 'https://placehold.it/300x200?text=Rocky' },
  { id: 6, name: 'Mittens', type: 'Cat', status: 'Found', lastSeen: '2024-03-18', photoUrl: 'https://placehold.it/300x200?text=Mittens' },
  // Add more mock data as needed
];
</script>