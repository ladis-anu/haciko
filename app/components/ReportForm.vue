<template>
    <form @submit.prevent="onSubmit" class="space-y-8 mb-16">
        <!-- Event Type -->
        <div class="space-y-2">
            <label class="block text-sm font-medium text-amber-950">Event Type</label>
            <div class="flex gap-4">
                <label v-for="option in eventTypes" :key="option.value" class="inline-flex items-center">
                    <input type="radio" :value="option.value" v-model="form.event_type" class="form-radio h-5 w-5 text-amber-600" />
                    <span class="ml-2 text-amber-900">{{ option.name }}</span>
                </label>
            </div>
            <p v-if="errors.event_type" class="text-sm text-rose-600">{{ errors.event_type }}</p>
        </div>

        <!-- Animal Information -->
        <div class="bg-white p-8 rounded-lg space-y-6">
            <h3 class="text-lg font-semibold text-amber-950">Animal Information</h3>

            <!-- Animal Type -->
            <div class="space-y-2">
                <label class="block text-sm font-medium text-amber-950">Animal Type</label>
                <div class="flex gap-4">
                    <label v-for="option in animalTypes" :key="option.value" class="relative">
                        <input type="radio" :value="option.value" v-model="form.animal_type" class="sr-only" @change="form.breed = null" />
                        <div class="w-24 h-24 flex flex-col items-center justify-center bg-white border-2 rounded-lg cursor-pointer transition-all duration-200" :class="form.animal_type === option.value ? 'border-amber-600 bg-white' : 'border-gray-300 hover:border-amber-400'">
                            <span class="mt-2 text-sm" :class="form.animal_type === option.value ? 'text-amber-900' : 'text-gray-700'">{{ option.name }}</span>
                        </div>
                    </label>
                </div>
            </div>

            <!-- Breed -->
            <div v-show="form.animal_type" class="space-y-2">
                <label for="breed" class="block text-sm font-medium text-amber-950">Breed</label>
                <select v-if="true" v-model="form.breed_id" id="breed" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4">
                    <option v-for="breed in computedBreeds" :key="breed.id" :value="breed.id">{{ breed.name }}</option>
                </select>
                <input v-else type="text" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" placeholder="No breeds available" disabled />
                <div v-if="!computedBreeds.length" class="text-red-500 text-sm mt-1">Please select an animal type to view available breeds.</div>
            </div>

            <!-- Name -->
            <div class="space-y-2">
                <label for="name" class="block text-sm font-medium text-amber-950">Name (Optional)</label>
                <input v-model="form.name" id="name" type="text" placeholder="Enter animal's name" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
                <div v-if="!form.name && errors.name" class="text-red-500 text-sm mt-1">{{ errors.name }}</div>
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
                <input v-model="form.color" id="color" type="text" placeholder="Enter color" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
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
                <label for="date" class="block text-sm font-medium text-amber-950">Date of {{ form.event_type === 'lost' ? 'Loss' : 'Finding' }}</label>
                <input v-model="form.event_date" id="date" type="date" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
            </div>
        </div>

        <!-- Photo Upload -->
        <div class="bg-white p-8 rounded-lg space-y-2">
            <label for="photo" class="block text-sm font-medium text-amber-950">Upload Photo</label>
            <input type="file" id="photo" @change="onFileChange" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
            <img v-if="form.photo_file" :src="getPhotoUrl(form.photo_file)" alt="Uploaded Photo" class="w-full aspect-[2/1] object-cover rounded-lg mb-4" />
        </div>

        <!-- Location Information -->
        <div class="bg-white p-8 rounded-lg space-y-6">
            <h3 class="text-lg font-semibold text-amber-950">Place of {{ form.event_type === 'lost' ? 'Loss' : 'Finding' }}</h3>

            <div class="space-y-2">
                <label for="region" class="block text-sm font-medium text-amber-950">Region</label>
                <select v-model="form.region_id" id="region" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4">
                    <option v-for="region in regionData" :key="region.id" :value="region.id">{{ region.name }}</option>
                </select>
            </div>

            <div class="space-y-2">
                <label for="district" class="block text-sm font-medium text-amber-950">District</label>
                <select v-model="form.district_id" id="district" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4">
                    <option v-for="district in computedDistricts" :key="district.id" :value="district.id">{{ district.name }}</option>
                </select>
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
            <h3 class="text-lg font-semibold text-amber-950">{{ form.event_type === 'lost' ? 'Owner' : 'Finder' }} Information</h3>

            <div class="space-y-2">
                <label for="fullName" class="block text-sm font-medium text-amber-950">Full Name (Optional)</label>
                <input v-model="form.full_name" id="fullName" type="text" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
            </div>

            <div class="space-y-2">
                <label for="email" class="block text-sm font-medium text-amber-950">Email</label>
                <input v-model="form.email" id="email" type="email" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
            </div>

            <div class="space-y-2">
                <label for="phone" class="block text-sm font-medium text-amber-950">Phone</label>
                <input v-model="form.phone" id="phone" type="tel" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm py-3 px-4" />
            </div>
        </div>

        <button type="submit" class="w-full flex justify-center py-3 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-amber-950 hover:bg-amber-900 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-amber-500">Submit Report</button>
    </form>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';
import type { AnimalBreed, AnimalFormData, District, Region } from '@/types';
import { ANIMAL_TYPES, EVENT_TYPES, GENDERS, SIZES } from '@/constants/formOptions';
import { FORM_FIELD_LABELS } from '@/constants/formFieldLabels';

const props = defineProps<{
    initialType?: 'lost' | 'found';
    savedFormData?: AnimalFormData;
}>();

const form = ref<AnimalFormData>({
    event_type: props.initialType || props.savedFormData?.event_type || 'lost',
    animal_type: props.savedFormData?.animal_type || '',
    breed_id: props.savedFormData?.breed_id ?? null,
    name: props.savedFormData?.name || '',
    gender: props.savedFormData?.gender || '',
    color: props.savedFormData?.color || '',
    age: props.savedFormData?.age ?? null,
    size: props.savedFormData?.size || '',
    event_date: props.savedFormData?.event_date || '',
    region_id: props.savedFormData?.region_id || 0,
    district_id: props.savedFormData?.district_id || 0,
    city: props.savedFormData?.city || '',
    street: props.savedFormData?.street || '',
    zip: props.savedFormData?.zip || '',
    full_name: props.savedFormData?.full_name || '',
    email: props.savedFormData?.email || '',
    phone: props.savedFormData?.phone || '',
    photo_file: props.savedFormData?.photo_file || null,
});

const errors = reactive<Partial<Record<keyof AnimalFormData, string>>>({});

const eventTypes = EVENT_TYPES;
const animalTypes = ANIMAL_TYPES;
const genders = GENDERS;
const sizes = SIZES;

const numericSelectionFields: Array<keyof AnimalFormData> = ['region_id', 'district_id'];

const isEmptyValue = (value: unknown, field: keyof AnimalFormData) => {
    if (value === null || value === undefined) return true;

    if (typeof value === 'string') {
        return value.trim().length === 0;
    }

    if (typeof value === 'number') {
        if (numericSelectionFields.includes(field)) {
            return value === 0;
        }

        return Number.isNaN(value);
    }

    return false;
};

const requiredFields: (keyof AnimalFormData)[] = [
    'event_type',
    'animal_type',
    'gender',
    'color',
    'size',
    'event_date',
    'region_id',
    'district_id',
    'city',
    'street',
    'zip',
    'email',
    'phone',
];

const clearError = (field: keyof AnimalFormData) => {
    if (errors[field]) {
        delete errors[field];
    }
};

requiredFields.forEach(field => {
    watch(
        () => form.value[field],
        newValue => {
            if (!isEmptyValue(newValue, field)) {
                clearError(field);
            }
        },
    );
});

watch(
    () => form.value.animal_type,
    () => {
        form.value.breed_id = null;
    },
);

watch(
    () => form.value.region_id,
    () => {
        form.value.district_id = 0;
    },
);

const { data: regionData } = await useFetch<Region[]>('/api/region');
const { data: districtData } = await useFetch<District[]>('/api/district');
const { data: breedData } = await useFetch<AnimalBreed[]>('/api/breed');

const computedBreeds = computed(() => {
    if (!form.value.animal_type) return [];
    return breedData.value?.filter(breed => breed.animal_type === form.value.animal_type) ?? [];
});

const computedDistricts = computed(() => {
    if (!form.value.region_id) return [];
    const districts = districtData.value?.filter(district => district.region_id === form.value.region_id) ?? [];

    if (districts.length === 1) {
        form.value.district_id = districts[0].id;
    }

    return districts.map(district => ({ id: district.id, name: district.name }));
});

const emit = defineEmits<{
    (e: 'moveToReview', formData: AnimalFormData): void;
}>();

const photoPreview = ref<string | null>(null);

const setPhotoPreview = (file: File | null) => {
    if (import.meta.server) return;

    if (photoPreview.value) {
        URL.revokeObjectURL(photoPreview.value);
        photoPreview.value = null;
    }

    if (file) {
        photoPreview.value = URL.createObjectURL(file);
    }
};

watch(
    () => form.value.photo_file,
    newFile => {
        if (newFile instanceof File) {
            setPhotoPreview(newFile);
        } else {
            setPhotoPreview(null);
        }
    },
    { immediate: true },
);

const onSubmit = () => {
    if (validateForm()) {
        emit('moveToReview', { ...form.value });
    }
};

const validateForm = () => {
    Object.keys(errors).forEach(key => {
        delete errors[key as keyof AnimalFormData];
    });

    let isValid = true;

    requiredFields.forEach(field => {
        if (isEmptyValue(form.value[field], field)) {
            errors[field] = `${FORM_FIELD_LABELS[field]} is required.`;
            isValid = false;
        }
    });

    return isValid;
};

const onFileChange = (event: Event) => {
    const target = event.target as HTMLInputElement;
    const file = target.files?.[0] ?? null;

    form.value.photo_file = file;
};

onBeforeUnmount(() => {
    setPhotoPreview(null);
});
</script>
