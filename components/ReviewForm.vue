<template>
    <div class="space-y-8">
        <h2 class="text-2xl font-bold text-amber-950">Review Your Report</h2>

        <div v-for="[key, value] in Object.entries(localFormData)" :key="key" class="border-b border-amber-200 pb-4">
            <h3 class="text-lg font-semibold text-amber-950 capitalize">{{ formatKey(key) }}</h3>
            <p class="text-amber-900">{{ value !== null ? value : 'Not provided' }}</p>
        </div>

        <div class="flex justify-between">
            <button @click="editForm" class="py-2 px-4 border border-amber-600 rounded-md text-amber-600 hover:bg-amber-50">Edit</button>
            <button @click="submitForm" class="py-2 px-4 bg-amber-600 text-white rounded-md hover:bg-amber-700">Confirm Submission</button>
        </div>

        <p v-if="error" class="text-red-600">{{ error }}</p>
    </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue';
import { useSupabaseClient } from '#imports';
import type { AnimalFormData } from '@/types/AnimalFormData';

// Update the supabase client initialization
const supabase = useSupabaseClient();

// TODO: AnimalFormData

const props = defineProps<{
    formData: AnimalFormData; // Ensure this matches the updated AnimalData
}>();

const emit = defineEmits<{
    (e: 'confirm', formData: AnimalFormData): void;
    (e: 'edit', formData: AnimalFormData): void;
}>();

const error = ref('');

// Create a reactive copy of the form data
const localFormData = reactive<AnimalFormData>({ ...props.formData });

function formatKey(key: string): string {
    return key.replace(/([A-Z])/g, ' $1').trim();
}

function submitForm() {
    console.log(localFormData);
    emit('confirm', { ...localFormData });
}

function editForm() {
    emit('edit', { ...localFormData });
}
</script>
