<template>
  <div class="space-y-8">
    <h2 class="text-2xl font-bold text-amber-950">Review Your Report</h2>

    <div v-for="[key, value] in Object.entries(localFormData)" :key="key" class="border-b border-amber-200 pb-4">
      <h3 class="text-lg font-semibold text-amber-950 capitalize">{{ formatKey(key) }}</h3>
      <p class="text-amber-900">{{ value !== null ? value : 'Not provided' }}</p>
    </div>

    <div class="flex justify-between">
      <button @click="editForm" class="py-2 px-4 border border-amber-600 rounded-md text-amber-600 hover:bg-amber-50">
        Edit
      </button>
      <button @click="confirmSubmission" class="py-2 px-4 bg-amber-600 text-white rounded-md hover:bg-amber-700">
        Confirm Submission
      </button>
    </div>

    <p v-if="error" class="text-red-600">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { useSupabaseClient } from '#imports'
import { useRuntimeConfig } from '#imports'

// Update the supabase client initialization
const supabase = useSupabaseClient()

interface AnimalData {
  eventType: 'lost' | 'found';
  animalType: string;
  breed: string;
  name: string;
  gender: string;
  color: string;
  age: number | null;
  size: string;
  date: string;
  region: string;
  district: string;
  city: string;
  street: string;
  zip: string;
  fullName: string;
  email: string;
  phone: string;
}

const props = defineProps<{
  formData: AnimalData; // Ensure this matches the updated AnimalData
}>()

const emit = defineEmits<{
  (e: 'confirm'): void
  (e: 'edit', formData: AnimalData): void
}>()

const error = ref('')
const config = useRuntimeConfig()
console.log('Supabase URL:', config.public.supabaseUrl)
console.log('Supabase Key:', config.public.supabaseKey ? 'Set' : 'Not set')

// Create a reactive copy of the form data
const localFormData = reactive<AnimalData>({ ...props.formData })

function formatKey(key: string): string {
  return key.replace(/([A-Z])/g, ' $1').trim()
}

async function confirmSubmission() {
  error.value = '';
  
  if (!supabase) {
    error.value = 'Unable to connect to the database. Please try again later.';
    return;
  }

  try {
    console.log('Submitting data:', JSON.stringify(localFormData, null, 2)); // Log the data being submitted
    const { data, error: supabaseError } = await supabase
    .from('animal_reports')
    .insert([
      {
        name: localFormData.name,
        type: localFormData.animalType,
        status: localFormData.eventType,
        last_seen: localFormData.date,
        breed: localFormData.breed,
        gender: localFormData.gender,
        color: localFormData.color,
        age: localFormData.age,
        size: localFormData.size,
        region: localFormData.region,
        district: localFormData.district,
        city: localFormData.city,
        street: localFormData.street,
        zip: localFormData.zip,
        owner_name: localFormData.fullName,
        owner_email: localFormData.email,
        owner_phone: localFormData.phone
      }
    ]); // Wrap in an array

    if (supabaseError) {
      console.error('Supabase error:', supabaseError);
      const errorMessage = supabaseError.message || 
        (supabaseError.details ? JSON.stringify(supabaseError.details) : 'Unknown Supabase error');
      throw new Error(`Supabase error: ${errorMessage}`);
    }
    console.log('Sending to Supabase:', JSON.stringify(localFormData, null, 2));

    if (!data) {
      throw new Error('No data returned from Supabase');
    }

    console.log('Submission successful:', JSON.stringify(data, null, 2));
    emit('confirm');
  } catch (e: unknown) {
    console.error('Error submitting form:', e);
    if (e instanceof Error) {
      error.value = e.message;
    } else {
      error.value = 'An unknown error occurred while submitting the form. Please try again.';
    }
  }
}

function editForm() {
  emit('edit', { ...localFormData }) // Pass a copy of localFormData
}
</script>