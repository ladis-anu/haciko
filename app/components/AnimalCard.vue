<template>
    <div class="bg-white shadow-md rounded-lg p-4">
        <NuxtLink :to="`/animal/${animal.id}`">
            <img :src="$animalUtils.animalPhoto(animal)" :alt="animal.name" class="w-full h-48 object-cover rounded-md mb-2 cursor-pointer" />
            <h2 class="text-xl font-semibold mb-2 cursor-pointer">{{ animal.name }}</h2>
        </NuxtLink>
        <p class="text-gray-600 mb-2">{{ animal.animal_type }} - {{ animal.event_type }}</p>
        <p class="text-sm text-gray-500 mb-2">Last seen: {{ $dateUtils.formatDate(animal.last_seen) }}</p>
        <div class="flex justify-between items-center">
            <button :class="['px-4 py-2 rounded text-white text-sm font-medium', actionButtonVariant]" @click="handleAction">
                {{ actionLabel }}
            </button>
            <NuxtLink :to="`/animal/${animal.id}`">
                <button class="px-4 py-2 rounded border border-amber-600 text-amber-600 hover:bg-amber-50 text-sm font-medium">View Details</button>
            </NuxtLink>
        </div>
    </div>
</template>

<script setup lang="ts">
import type { AnimalDetail } from '@/types';
const props = defineProps<{
    animal: AnimalDetail;
}>();

const { $animalUtils, $dateUtils } = useNuxtApp();

const isLost = computed(() => {
    const status = props.animal.status?.toLowerCase();
    const eventType = props.animal.event_type?.toLowerCase();
    return status === 'lost' || eventType === 'lost';
});
const actionButtonVariant = computed(() => (isLost.value ? 'bg-amber-600 hover:bg-amber-700' : 'bg-green-600 hover:bg-green-700'));
const actionLabel = computed(() => (isLost.value ? 'Report Found' : 'Claim Pet'));

const handleAction = () => {
    const actionType = isLost.value ? 'found' : 'claim';
    void navigateTo({
        path: '/report',
        query: {
            type: isLost.value ? 'found' : 'lost',
            animalId: props.animal.id.toString(),
            action: actionType,
        },
    });
};

defineExpose({
    actionButtonVariant,
    actionLabel,
    handleAction,
    isLost,
    $animalUtils,
    $dateUtils,
});
</script>
