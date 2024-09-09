<template>
  <form @submit.prevent="onSubmit" class="space-y-6">
    <fieldset class="bg-amber-100 p-6 rounded-lg shadow-md">
      <!-- Event Type -->
      <div class="space-y-2">
        <label for="eventType" class="block text-sm font-medium text-amber-950">Event Type</label>
        <div class="flex gap-4">
          <label v-for="option in eventTypes" :key="option.value" class="inline-flex items-center">
            <input type="radio" :value="option.value" v-model="form.eventType" class="form-radio h-4 w-4 text-amber-600">
            <span class="ml-2 text-amber-900">{{ option.name }}</span>
          </label>
        </div>
      </div>

      <!-- Animal Type -->
      <div class="space-y-2 mt-4">
        <label for="animalType" class="block text-sm font-medium text-amber-950">Animal Type</label>
        <select v-model="form.animalType" class="mt-1 block w-full pl-3 pr-10 py-2 text-base border-amber-300 focus:outline-none focus:ring-amber-500 focus:border-amber-500 sm:text-sm rounded-md">
          <option value="">Select animal type</option>
          <option v-for="option in animalTypes" :key="option.value" :value="option.value">
            {{ option.name }}
          </option>
        </select>
      </div>

      <!-- Breed -->
      <div v-if="form.animalType" class="space-y-2 mt-4">
        <label for="breed" class="block text-sm font-medium text-amber-950">Breed</label>
        <input v-model="form.breed" id="breed" type="text" placeholder="Enter breed" class="mt-1 block w-full border-amber-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm">
      </div>

      <!-- Gender -->
      <div class="space-y-2 mt-4">
        <label class="block text-sm font-medium text-amber-950">Gender</label>
        <div class="flex gap-4">
          <label v-for="option in genders" :key="option.value" class="inline-flex items-center">
            <input type="radio" :value="option.value" v-model="form.gender" class="form-radio h-4 w-4 text-amber-600">
            <span class="ml-2 text-amber-900">{{ option.name }}</span>
          </label>
        </div>
      </div>

      <!-- Size -->
      <div class="space-y-2 mt-4">
        <label class="block text-sm font-medium text-amber-950">Size</label>
        <div class="flex gap-4">
          <label v-for="option in sizes" :key="option.value" class="inline-flex items-center">
            <input type="radio" :value="option.value" v-model="form.size" class="form-radio h-4 w-4 text-amber-600">
            <span class="ml-2 text-amber-900">{{ option.name }}</span>
          </label>
        </div>
      </div>
    </fieldset>

    <button type="submit" class="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-amber-950 hover:bg-amber-900 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-amber-500">
      Submit Report
    </button>
  </form>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const props = defineProps<{
  initialType?: 'lost' | 'found'
}>()

const form = ref({
  eventType: props.initialType || 'lost',
  animalType: '',
  breed: '',
  gender: '',
  size: '',
})

const eventTypes = [
  { name: 'Lost', value: 'lost' },
  { name: 'Found', value: 'found' },
]

const animalTypes = [
  { name: 'Dog', value: 'dog' },
  { name: 'Cat', value: 'cat' },
  { name: 'Bird', value: 'bird' },
]

const genders = [
  { name: 'Male', value: 'male' },
  { name: 'Female', value: 'female' },
  { name: 'Unknown', value: 'unknown' },
]

const sizes = [
  { name: 'Small', value: 'small' },
  { name: 'Medium', value: 'medium' },
  { name: 'Large', value: 'large' },
]

function onSubmit() {
  console.log('Form submitted:', form.value)
}
</script>