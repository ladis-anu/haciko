<template>
  <div v-if="animal">
    <h1 class="text-3xl font-bold mb-6">{{ animal.name }}</h1>
    <div class="flex flex-col md:flex-row gap-8">
      <img :src="animal.photoUrl" :alt="animal.name" class="w-full md:w-1/2 h-64 object-cover rounded-lg">
      <div>
        <p class="text-xl mb-2"><strong>Type:</strong> {{ animal.type }}</p>
        <p class="text-xl mb-2"><strong>Status:</strong> {{ animal.status }}</p>
        <p class="text-xl mb-2"><strong>Last seen:</strong> {{ animal.lastSeen }}</p>
        <Button :label="animal.status === 'Lost' ? 'Report Found' : 'Claim Pet'" class="p-button-lg mt-4" />
      </div>
    </div>
  </div>
  <div v-else>
    <p>Animal not found</p>
  </div>
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router';

interface Animal {
  id: number;
  name: string;
  type: string;
  status: 'Lost' | 'Found';
  lastSeen: string;
  photoUrl: string;
}

const route = useRoute();
const animalId = Number(route.params.id);

// Mock data for all animals (replace with actual data fetching logic)
const allAnimals: Animal[] = [
  { id: 1, name: 'Max', type: 'Dog', status: 'Lost', lastSeen: '2024-03-15', photoUrl: 'https://placehold.it/300x200?text=Max' },
  { id: 2, name: 'Whiskers', type: 'Cat', status: 'Found', lastSeen: '2024-03-14', photoUrl: 'https://placehold.it/300x200?text=Whiskers' },
  { id: 3, name: 'Buddy', type: 'Dog', status: 'Lost', lastSeen: '2024-03-13', photoUrl: 'https://placehold.it/300x200?text=Buddy' },
  { id: 4, name: 'Luna', type: 'Cat', status: 'Lost', lastSeen: '2024-03-16', photoUrl: 'https://placehold.it/300x200?text=Luna' },
  { id: 5, name: 'Rocky', type: 'Dog', status: 'Found', lastSeen: '2024-03-17', photoUrl: 'https://placehold.it/300x200?text=Rocky' },
  { id: 6, name: 'Mittens', type: 'Cat', status: 'Found', lastSeen: '2024-03-18', photoUrl: 'https://placehold.it/300x200?text=Mittens' },
];

const animal = allAnimals.find(a => a.id === animalId);
</script>