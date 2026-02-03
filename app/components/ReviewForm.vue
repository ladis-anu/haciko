<template>
    <div class="space-y-8">
        <h2 class="text-2xl font-bold text-amber-950">{{ $t('form.review.title') }}</h2>

        <div v-for="[key, value] in Object.entries(localFormData)" :key="key" class="border-b border-amber-200 pb-4">
            <h3 class="text-lg font-semibold text-amber-950 capitalize">{{ formatKey(key) }}</h3>
            <p class="text-amber-900">{{ value !== null ? value : $t('common.notProvided') }}</p>
        </div>

        <div class="flex justify-between">
            <button
                @click="editForm"
                class="py-2 px-4 border border-amber-600 rounded-md text-amber-600 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-60"
                :disabled="isSubmitting">
                {{ $t('common.edit') }}
            </button>
            <button
                @click="submitForm"
                class="py-2 px-4 bg-amber-600 text-white rounded-md hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
                :disabled="isSubmitting">
                {{ $t('form.review.confirm') }}
            </button>
        </div>
    </div>
</template>

<script setup lang="ts">
import type { AnimalFormData } from '#shared/types/AnimalFormData';

const props = defineProps<{
    formData: AnimalFormData;
    isSubmitting?: boolean;
}>();

const emit = defineEmits<{
    (e: 'confirm', formData: AnimalFormData): void;
    (e: 'edit', formData: AnimalFormData): void;
}>();

const localFormData = reactive<AnimalFormData>({ ...props.formData });

function formatKey(key: string): string {
    return key.replace(/([A-Z])/g, ' $1').trim();
}

function submitForm() {
    if (props.isSubmitting) return;
    console.log(localFormData);
    emit('confirm', localFormData);
}

function editForm() {
    if (props.isSubmitting) return;
    emit('edit', localFormData);
}
</script>
