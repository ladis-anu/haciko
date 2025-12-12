<template>
    <form @submit.prevent="onSubmit" class="space-y-8 mb-16">
        <!-- Event Type -->
        <div class="space-y-2">
            <Label class="text-amber-950">{{ $t('form.report.eventType') }}</Label>
            <RadioGroup v-model="form.event_type" class="flex gap-4">
                <div v-for="option in eventTypes" :key="option.value" class="flex items-center space-x-2">
                    <RadioGroupItem :value="option.value" :id="`event-${option.value}`" />
                    <Label :for="`event-${option.value}`" class="text-amber-900 font-normal cursor-pointer">{{ $t(`animal.events.${option.value}`) }}</Label>
                </div>
            </RadioGroup>
            <p v-if="errors.event_type" class="text-sm text-rose-600">{{ errors.event_type }}</p>
        </div>

        <!-- Animal Information -->
        <Card class="bg-white">
            <CardHeader>
                <CardTitle class="text-lg text-amber-950">{{ $t('form.report.animalInfo') }}</CardTitle>
            </CardHeader>
            <CardContent class="space-y-6">
                <!-- Animal Type -->
                <div class="space-y-2">
                    <Label class="text-amber-950">{{ $t('form.report.animalType') }}</Label>
                    <div class="flex gap-4">
                        <label v-for="option in animalTypes" :key="option.value" class="relative">
                            <input type="radio" :value="option.value" v-model="form.animal_type" class="sr-only" @change="form.breed_id = null" />
                            <div class="w-24 h-24 flex flex-col items-center justify-center bg-white border-2 rounded-lg cursor-pointer transition-all duration-200" :class="form.animal_type === option.value ? 'border-amber-600 bg-white' : 'border-gray-300 hover:border-amber-400'">
                                <span class="mt-2 text-sm" :class="form.animal_type === option.value ? 'text-amber-900' : 'text-gray-700'">{{ $t(`animal.types.${option.value}`) }}</span>
                            </div>
                        </label>
                    </div>
                </div>

                <!-- Breed -->
                <div v-if="form.animal_type && form.animal_type !== 'other'" class="space-y-2">
                    <Label for="breed" class="text-amber-950">{{ $t('form.report.breed') }}</Label>
                    <Select v-model="form.breed_id">
                        <SelectTrigger class="w-full">
                            <SelectValue :placeholder="$t('form.report.selectBreed')" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem v-for="breed in computedBreeds" :key="breed.id" :value="breed.id">
                                {{ breed.name }}
                            </SelectItem>
                        </SelectContent>
                    </Select>
                    <div v-if="!computedBreeds.length" class="text-red-500 text-sm mt-1">{{ $t('form.report.selectTypeForBreeds') }}</div>
                    <p v-if="errors.breed_id" class="text-sm text-rose-600">{{ errors.breed_id }}</p>
                </div>

                <!-- Name -->
                <div class="space-y-2">
                    <Label for="name" class="text-amber-950">{{ $t('form.report.nameOptional') }}</Label>
                    <Input v-model="form.name" id="name" type="text" :placeholder="$t('form.report.namePlaceholder')" />
                    <div v-if="!form.name && errors.name" class="text-red-500 text-sm mt-1">{{ errors.name }}</div>
                </div>

                <!-- Gender -->
                <div class="space-y-2">
                    <Label class="text-amber-950">{{ $t('form.report.gender') }}</Label>
                    <RadioGroup v-model="form.gender" class="flex gap-4">
                        <div v-for="option in genders" :key="option.value" class="flex items-center space-x-2">
                            <RadioGroupItem :value="option.value" :id="`gender-${option.value}`" />
                            <Label :for="`gender-${option.value}`" class="text-amber-900 font-normal cursor-pointer">{{ $t(`animal.genders.${option.value}`) }}</Label>
                        </div>
                    </RadioGroup>
                </div>

                <!-- Color -->
                <div class="space-y-2">
                    <Label for="color" class="text-amber-950">{{ $t('form.report.color') }}</Label>
                    <Input v-model="form.color" id="color" type="text" :placeholder="$t('form.report.colorPlaceholder')" />
                </div>

                <!-- Age -->
                <div class="space-y-2">
                    <Label for="age" class="text-amber-950">{{ $t('form.report.ageOptional') }}</Label>
                    <Input v-model.number="form.age" id="age" type="number" min="0" :placeholder="$t('form.report.agePlaceholder')" />
                </div>

                <!-- Size -->
                <div class="space-y-2">
                    <Label class="text-amber-950">{{ $t('form.report.size') }}</Label>
                    <RadioGroup v-model="form.size" class="flex gap-4">
                        <div v-for="option in sizes" :key="option.value" class="flex items-center space-x-2">
                            <RadioGroupItem :value="option.value" :id="`size-${option.value}`" />
                            <Label :for="`size-${option.value}`" class="text-amber-900 font-normal cursor-pointer">{{ $t(`animal.sizes.${option.value}`) }}</Label>
                        </div>
                    </RadioGroup>
                </div>

                <!-- Date of Loss/Finding -->
                <div class="space-y-2">
                    <Label for="date" class="text-amber-950">{{ form.event_type === 'lost' ? $t('form.report.dateOfLoss') : $t('form.report.dateOfFinding') }}</Label>
                    <Input v-model="form.event_date" id="date" type="date" />
                </div>
            </CardContent>
        </Card>

        <!-- Photo Upload -->
        <Card class="bg-white">
            <CardHeader>
                <CardTitle class="text-lg text-amber-950">{{ $t('form.report.uploadPhoto') }}</CardTitle>
            </CardHeader>
            <CardContent class="space-y-4">
                <Input type="file" id="photo" @change="onFileChange" class="cursor-pointer" />
                <img v-if="form.photo_file" :src="getPhotoUrl(form.photo_file)" alt="Uploaded Photo" class="w-full aspect-[2/1] object-cover rounded-lg" />
            </CardContent>
        </Card>

        <!-- Location Information -->
        <Card class="bg-white">
            <CardHeader>
                <CardTitle class="text-lg text-amber-950">{{ form.event_type === 'lost' ? $t('form.report.placeOfLoss') : $t('form.report.placeOfFinding') }}</CardTitle>
            </CardHeader>
            <CardContent class="space-y-6">
                <div class="space-y-2">
                    <Label for="region" class="text-amber-950">{{ $t('form.report.region') }}</Label>
                    <Select v-model="form.region_id">
                        <SelectTrigger class="w-full">
                            <SelectValue :placeholder="$t('form.report.selectRegion')" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem v-for="region in regionData" :key="region.id" :value="region.id">
                                {{ region.name }}
                            </SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                <div class="space-y-2">
                    <Label for="district" class="text-amber-950">{{ $t('form.report.district') }}</Label>
                    <Select v-model="form.district_id">
                        <SelectTrigger class="w-full">
                            <SelectValue :placeholder="$t('form.report.selectDistrict')" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem v-for="district in computedDistricts" :key="district.id" :value="district.id">
                                {{ district.name }}
                            </SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                <div class="space-y-2">
                    <Label for="city" class="text-amber-950">{{ $t('form.report.city') }}</Label>
                    <Input v-model="form.city" id="city" type="text" />
                </div>

                <div class="space-y-2">
                    <Label for="street" class="text-amber-950">{{ $t('form.report.street') }}</Label>
                    <Input v-model="form.street" id="street" type="text" />
                </div>

                <div class="space-y-2">
                    <Label for="zip" class="text-amber-950">{{ $t('form.report.zip') }}</Label>
                    <Input v-model="form.zip" id="zip" type="text" />
                </div>
            </CardContent>
        </Card>

        <!-- Contact Information -->
        <Card class="bg-white">
            <CardHeader>
                <CardTitle class="text-lg text-amber-950">{{ form.event_type === 'lost' ? $t('form.report.contactInfoOwner') : $t('form.report.contactInfoFinder') }}</CardTitle>
            </CardHeader>
            <CardContent class="space-y-6">
                <div class="space-y-2">
                    <Label for="fullName" class="text-amber-950">{{ $t('form.report.fullNameOptional') }}</Label>
                    <Input v-model="form.full_name" id="fullName" type="text" />
                </div>

                <div class="space-y-2">
                    <Label for="email" class="text-amber-950">{{ $t('form.report.email') }}</Label>
                    <Input v-model="form.email" id="email" type="email" />
                </div>

                <div class="space-y-2">
                    <Label for="phone" class="text-amber-950">{{ $t('form.report.phone') }}</Label>
                    <Input v-model="form.phone" id="phone" type="tel" />
                </div>
            </CardContent>
        </Card>

        <Button type="submit" class="w-full bg-amber-950 hover:bg-amber-900">{{ $t('form.report.submit') }}</Button>
    </form>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';
import type { AnimalBreed } from '#shared/types/AnimalBreed';
import type { AnimalFormData } from '#shared/types/AnimalFormData';
import type { District } from '#shared/types/District';
import type { Region } from '#shared/types/Region';
import { ANIMAL_TYPES, EVENT_TYPES, GENDERS, SIZES } from '@/constants/formOptions';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';

const { t } = useI18n();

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

const requiresBreed = computed(() => Boolean(form.value.animal_type) && form.value.animal_type !== 'other');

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
        clearError('breed_id');
    },
);

watch(
    () => form.value.breed_id,
    newValue => {
        if (!isEmptyValue(newValue, 'breed_id')) {
            clearError('breed_id');
        }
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
    if (!form.value.animal_type || form.value.animal_type === 'other') return [];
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
            errors[field] = t('validation.required', { field: t(`form.fields.${field}`) });
            isValid = false;
        }
    });

    if (requiresBreed.value && isEmptyValue(form.value.breed_id, 'breed_id')) {
        errors.breed_id = t('validation.required', { field: t('form.fields.breed_id') });
        isValid = false;
    }

    return isValid;
};

const onFileChange = (event: Event) => {
    const target = event.target as HTMLInputElement;
    const file = target.files?.[0] ?? null;

    form.value.photo_file = file;
};

const getPhotoUrl = (file: File) => {
    return photoPreview.value || '';
};

onBeforeUnmount(() => {
    setPhotoPreview(null);
});
</script>
