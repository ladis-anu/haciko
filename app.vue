<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>

<script setup lang="ts">
interface Animal {
  id: number;
  name: string;
  type: string;
  status: 'Lost' | 'Found';
  lastSeen: string;
}

// Mock data for recent animals (replace with actual data fetching logic)
const recentAnimals: Animal[] = [
  { id: 1, name: 'Max', type: 'Dog', status: 'Lost', lastSeen: '2024-03-15' },
  { id: 2, name: 'Whiskers', type: 'Cat', status: 'Found', lastSeen: '2024-03-14' },
  { id: 3, name: 'Buddy', type: 'Dog', status: 'Lost', lastSeen: '2024-03-13' },
  // Add more mock data as needed
];
</script>
