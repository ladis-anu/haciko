<template>
  <div v-if="animal" class="max-w-2xl mx-auto mt-8">
    <h1 class="text-3xl font-bold mb-4">{{ animal.name }}</h1>
    <img :src="getAnimalPhoto(animal.type)" :alt="animal.name" class="w-full h-64 object-cover rounded-lg mb-4">
    <div class="bg-white shadow rounded-lg p-6">
      <p><strong>Type:</strong> {{ animal.type }}</p>
      <p><strong>Status:</strong> {{ animal.status }}</p>
      <p><strong>Last Seen:</strong> {{ formatDate(animal.lastSeen) }}</p>
      <!-- Add more details as needed -->
    </div>
    <div v-if="user" class="mt-4">
      <button 
        :class="[ 
          'px-4 py-2 rounded text-white text-sm font-medium',
          animal.status === 'Lost' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-green-600 hover:bg-green-700'
        ]"
        @click="handleAction"
      >
        {{ animal.status === 'Lost' ? 'Report Found' : 'Claim Pet' }}
      </button>
    </div>
  </div>
  <div v-else-if="loading" class="text-center mt-8">Loading...</div>
  <div v-else class="text-center mt-8 text-red-600">Animal not found</div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useSupabaseClient, useSupabaseUser } from '#imports'

const route = useRoute()
const supabase = useSupabaseClient()
const user = useSupabaseUser()

const animal = ref(null)
const loading = ref(true)

onMounted(async () => {
  const { data, error } = await supabase
    .from('animals')
    .select('*')
    .eq('id', route.params.id)
    .single()

  if (error) {
    console.error('Error fetching animal:', error)
  } else {
    animal.value = data
  }
  loading.value = false
})

function getAnimalPhoto(type) {
  const size = '640/480';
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

function formatDate(dateString) {
  return new Date(dateString).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}

function handleAction() {
  // Implement the action logic here (e.g., reporting found or claiming pet)
  console.log(`${animal.value.status === 'Lost' ? 'Reporting found' : 'Claiming'} animal with ID: ${animal.value.id}`)
}
</script>