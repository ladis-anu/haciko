<template>
  <div>
    <h1 class="text-3xl font-bold mb-6">Lost Animals</h1>
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      <AnimalCard v-for="animal in lostAnimals" :key="animal.id" :animal="animal" />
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

// Mock data for lost animals (replace with actual data fetching logic)
const lostAnimals: Animal[] = [
  { id: 1, name: 'Max', type: 'Dog', status: 'Lost', lastSeen: '2024-03-15', photoUrl: 'https://placehold.it/300x200?text=Max' },
  { id: 3, name: 'Buddy', type: 'Dog', status: 'Lost', lastSeen: '2024-03-13', photoUrl: 'https://placehold.it/300x200?text=Buddy' },
  { id: 4, name: 'Luna', type: 'Cat', status: 'Lost', lastSeen: '2024-03-16', photoUrl: 'https://placehold.it/300x200?text=Luna' },
  // Add more mock data as needed
];
</script>