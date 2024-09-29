<template>
    <form @submit.prevent="onSubmit" class="space-y-8 mb-16">
        <!-- Event Type -->
        <div class="space-y-2">
            <label class="block text-sm font-medium text-amber-950">Event Type</label>
            <div class="flex gap-4">
                <label v-for="option in eventTypes" :key="option.value" class="inline-flex items-center">
                    <input type="radio" :value="option.value" v-model="form.eventType" class="form-radio h-5 w-5 text-amber-600" />
                    <span class="ml-2 text-amber-900">{{ option.name }}</span>
                </label>
            </div>
        </div>

        <!-- Animal Information -->
        <div class="bg-white p-8 rounded-lg space-y-6">
            <h3 class="text-lg font-semibold text-amber-950">Animal Information</h3>

            <!-- Animal Type -->
            <div class="space-y-2">
                <label class="block text-sm font-medium text-amber-950">Animal Type</label>
                <div class="flex gap-4">
                    <label v-for="option in animalTypes" :key="option.value" class="relative">
                        <input type="radio" :value="option.value" v-model="form.animalType" class="sr-only" @change="form.breed = ''" />
                        <div class="w-24 h-24 flex flex-col items-center justify-center bg-white border-2 rounded-lg cursor-pointer transition-all duration-200" :class="form.animalType === option.value ? 'border-amber-600 bg-white' : 'border-gray-300 hover:border-amber-400'">
                            <component :is="option.icon" class="w-12 h-12" :class="form.animalType === option.value ? 'text-amber-600' : 'text-gray-500'" />
                            <span class="mt-2 text-sm" :class="form.animalType === option.value ? 'text-amber-900' : 'text-gray-700'">{{ option.name }}</span>
                        </div>
                    </label>
                </div>
            </div>

            <!-- Breed -->
            <div v-if="form.animalType" class="space-y-2">
                <label for="breed" class="block text-sm font-medium text-amber-950">Breed</label>
                <input v-model="form.breed" @input="searchBreed" list="breeds" id="breed" type="text" placeholder="Enter breed" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
                <datalist id="breeds">
                    <option v-for="breed in filteredBreeds" :key="breed" :value="breed"></option>
                </datalist>
            </div>

            <!-- Name -->
            <div class="space-y-2">
                <label for="name" class="block text-sm font-medium text-amber-950">Name (Optional)</label>
                <input v-model="form.name" id="name" type="text" placeholder="Enter animal's name" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
            </div>

            <!-- Gender -->
            <div class="space-y-2">
                <label class="block text-sm font-medium text-amber-950">Gender</label>
                <div class="flex gap-4">
                    <label v-for="option in genders" :key="option.value" class="inline-flex items-center">
                        <input type="radio" :value="option.value" v-model="form.gender" class="form-radio h-5 w-5 text-amber-600" />
                        <span class="ml-2 text-amber-900">{{ option.name }}</span>
                    </label>
                </div>
            </div>

            <!-- Color -->
            <div class="space-y-2">
                <label for="color" class="block text-sm font-medium text-amber-950">Color</label>
                <input v-model="form.color" id="color" type="text" list="colors" placeholder="Select or enter color" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
                <datalist id="colors">
                    <option v-for="color in commonColors" :key="color" :value="color"></option>
                </datalist>
            </div>

            <!-- Age -->
            <div class="space-y-2">
                <label for="age" class="block text-sm font-medium text-amber-950">Age (Optional)</label>
                <input v-model.number="form.age" id="age" type="number" min="0" placeholder="Enter age" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
            </div>

            <!-- Size -->
            <div class="space-y-2">
                <label class="block text-sm font-medium text-amber-950">Size</label>
                <div class="flex gap-4">
                    <label v-for="option in sizes" :key="option.value" class="inline-flex items-center">
                        <input type="radio" :value="option.value" v-model="form.size" class="form-radio h-5 w-5 text-amber-600" />
                        <span class="ml-2 text-amber-900">{{ option.name }}</span>
                    </label>
                </div>
            </div>

            <!-- Date of Loss/Finding -->
            <div class="space-y-2">
                <label for="date" class="block text-sm font-medium text-amber-950">Date of {{ form.eventType === 'lost' ? 'Loss' : 'Finding' }}</label>
                <input v-model="form.date" id="date" type="date" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
            </div>
        </div>

        <!-- Location Information -->
        <div class="bg-white p-8 rounded-lg space-y-6">
            <h3 class="text-lg font-semibold text-amber-950">Place of {{ form.eventType === 'lost' ? 'Loss' : 'Finding' }}</h3>

            <div class="space-y-2">
                <label for="region" class="block text-sm font-medium text-amber-950">Region</label>
                <input v-model="form.region" id="region" type="text" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
            </div>

            <div class="space-y-2">
                <label for="district" class="block text-sm font-medium text-amber-950">District</label>
                <input v-model="form.district" id="district" type="text" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
            </div>

            <div class="space-y-2">
                <label for="city" class="block text-sm font-medium text-amber-950">City</label>
                <input v-model="form.city" id="city" type="text" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
            </div>

            <div class="space-y-2">
                <label for="street" class="block text-sm font-medium text-amber-950">Street and House Number</label>
                <input v-model="form.street" id="street" type="text" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
            </div>

            <div class="space-y-2">
                <label for="zip" class="block text-sm font-medium text-amber-950">ZIP</label>
                <input v-model="form.zip" id="zip" type="text" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
            </div>
        </div>

        <!-- Contact Information -->
        <div class="bg-white p-8 rounded-lg space-y-6">
            <h3 class="text-lg font-semibold text-amber-950">{{ form.eventType === 'lost' ? 'Owner' : 'Finder' }} Information</h3>

            <div class="space-y-2">
                <label for="fullName" class="block text-sm font-medium text-amber-950">Full Name (Optional)</label>
                <input v-model="form.fullName" id="fullName" type="text" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
            </div>

            <div class="space-y-2">
                <label for="email" class="block text-sm font-medium text-amber-950">Email</label>
                <input v-model="form.email" id="email" type="email" required class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
            </div>

            <div class="space-y-2">
                <label for="phone" class="block text-sm font-medium text-amber-950">Phone</label>
                <input v-model="form.phone" id="phone" type="tel" required class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
            </div>
        </div>

        <button type="submit" class="w-full flex justify-center py-3 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-amber-950 hover:bg-amber-900 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-amber-500">Submit Report</button>
    </form>
</template>

<script setup lang="ts">
import type { EventType, AnimalGender, AnimalSize, AnimalTypeFormField } from '@/types';
import { ref, computed } from 'vue';

// SVG icons as components
const DogIcon = {
    template: `
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4.5 19.5l15-15m0 0H8.25m11.25 0v11.25" />
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 01-.659 1.591l-5.432 5.432a2.25 2.25 0 00-.659 1.591v2.927a2.25 2.25 0 01-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 00-.659-1.591L3.659 7.409A2.25 2.25 0 013 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0112 3z" />
    </svg>
  `,
};

const CatIcon = {
    template: `
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 01-.659 1.591l-5.432 5.432a2.25 2.25 0 00-.659 1.591v2.927a2.25 2.25 0 01-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 00-.659-1.591L3.659 7.409A2.25 2.25 0 013 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0112 3z" />
    </svg>
  `,
};

const BirdIcon = {
    template: `
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
    </svg>
  `,
};

const props = defineProps<{
    initialType?: 'lost' | 'found';
}>();

const form = ref({
    eventType: props.initialType || 'lost',
    animalType: '',
    breed: '',
    name: '',
    gender: '',
    color: '',
    age: null as number | null,
    size: '',
    date: '',
    region: '',
    district: '',
    city: '',
    street: '',
    zip: '',
    fullName: '',
    email: '',
    phone: '',
});

const eventTypes: EventType[] = [
    { name: 'Lost', value: 'lost' },
    { name: 'Found', value: 'found' },
];

const animalTypes: AnimalTypeFormField[] = [
    { name: 'Dog', value: 'dog', icon: '/path/to/dog-icon.svg' },
    { name: 'Cat', value: 'cat', icon: '/path/to/cat-icon.svg' },
    { name: 'Bird', value: 'bird', icon: '/path/to/bird-icon.svg' },
];

const genders: AnimalGender[] = [
    { name: 'Male', value: 'male' },
    { name: 'Female', value: 'female' },
];

const sizes: AnimalSize[] = [
    { name: 'Tiny', value: 'tiny' },
    { name: 'Small', value: 'small' },
    { name: 'Medium', value: 'medium' },
    { name: 'Large', value: 'large' },
];

// thinking about
const commonColors = ['Black', 'White', 'Brown', 'Gray', 'Orange', 'Cream', 'Tan', 'Golden', 'Red', 'Blue', 'Silver'];

// thinking about ...
const breeds = {
    dog: ['Labrador Retriever', 'German Shepherd', 'Golden Retriever', 'French Bulldog', 'Bulldog', 'Poodle', 'Beagle', 'Rottweiler', 'Pointer', 'Dachshund'],
    cat: ['Siamese', 'Persian', 'Maine Coon', 'Ragdoll', 'Bengal', 'Abyssinian', 'Birman', 'Oriental Shorthair', 'Sphynx', 'Devon Rex'],
    bird: ['Canary', 'Budgerigar', 'Cockatiel', 'Lovebird', 'Finch', 'Parrotlet', 'Conure', 'African Grey Parrot', 'Cockatoo', 'Macaw'],
};

const filteredBreeds = computed(() => {
    if (!form.value.animalType) return [];
    return breeds[form.value.animalType as keyof typeof breeds] || [];
});

function searchBreed(event: Event) {
    const input = event.target as HTMLInputElement;
    const query = input.value.toLowerCase();
    const animalType = form.value.animalType as keyof typeof breeds;
    const breedList = breeds[animalType] || [];
    filteredBreeds.value = breedList.filter(breed => breed.toLowerCase().includes(query));
}

const emit = defineEmits<{
    (e: 'moveToReview', formData: typeof form.value): void;
}>();

function onSubmit() {
    // Validate form data before moving to review
    if (validateForm()) {
        // Move to the review step
        emit('moveToReview', { ...form.value });
    } else {
        // Show error message or handle invalid form
        console.error('Form validation failed');
        // You might want to use a toast or notification system here
    }
}

function validateForm() {
    // Add your form validation logic here
    // For example:
    if (!form.value.eventType || !form.value.animalType) {
        return false;
    }
    // Add more validation as needed
    return true;
}

import { useSupabaseClient } from '#imports';
import { useRouter } from '#imports';

const supabase = useSupabaseClient();
const router = useRouter();

async function confirmSubmission() {
    try {
        if (!supabase) {
            throw new Error('Supabase client is not initialized');
        }

        // Add the listing to Supabase table
        const { data, error } = await supabase.from('animal_reports').insert([form.value]);

        if (error) throw error;

        // Show success message
        // You might want to use a toast or notification system here
        console.log('Report submitted successfully!');

        // Redirect to user's dashboard or show the listing on the web
        // This depends on your app's routing structure
        await router.push('/dashboard');
    } catch (error) {
        console.error('Error submitting report:', error);
        // Show error message to the user
        // You might want to use a toast or notification system here
    }
}
</script>
