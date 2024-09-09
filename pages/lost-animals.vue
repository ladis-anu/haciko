<template>
  <div class="container mx-auto px-4 py-8">
    <h1 class="text-3xl font-bold mb-6">Lost Animals</h1>
    <div class="mb-6 flex justify-between items-center">
      <Dropdown
        v-model="sortOption"
        :options="sortOptions"
        optionLabel="name"
        placeholder="Sort by"
        class="w-48"
      />
      <Button label="Filter" icon="pi pi-filter" @click="showFilterDialog = true" />
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      <AnimalCard
        v-for="animal in sortedAnimals"
        :key="animal.id"
        :animal="animal"
        @view-details="viewDetails"
      />
    </div>
    <Dialog v-model:visible="showFilterDialog" header="Filter Options" :style="{ width: '50vw' }">
      <!-- Add filter options here -->
    </Dialog>
  </div>
</template>

<script>
import { ref, computed } from 'vue'
import Dropdown from 'primevue/dropdown'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import AnimalCard from '~/components/AnimalCard.vue'

export default {
  components: {
    Dropdown,
    Button,
    Dialog,
    AnimalCard,
  },
  setup() {
    const sortOption = ref(null)
    const sortOptions = [
      { name: 'Date (Newest)', value: 'date-desc' },
      { name: 'Date (Oldest)', value: 'date-asc' },
      { name: 'Name (A-Z)', value: 'name-asc' },
      { name: 'Name (Z-A)', value: 'name-desc' },
    ]
    const showFilterDialog = ref(false)

    // Dummy data for lost animals
    const lostAnimals = ref([
      // Add 20 dummy animal objects here
    ])

    const sortedAnimals = computed(() => {
      // Implement sorting logic based on sortOption.value
      return lostAnimals.value
    })

    function viewDetails(animalId) {
      // Navigate to the animal details page
    }

    return {
      sortOption,
      sortOptions,
      showFilterDialog,
      sortedAnimals,
      viewDetails,
    }
  },
}
</script>