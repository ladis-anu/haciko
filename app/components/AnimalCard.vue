<template>
    <Card>
        <CardHeader>
            <NuxtLink :to="`/animal/${animal.id}`">
                <img :src="$animalUtils.animalPhoto(animal)" :alt="animal.name" class="w-full h-48 object-cover rounded-md mb-2 cursor-pointer" />
                <h2 class="text-xl font-semibold mb-2 cursor-pointer">{{ animal.name }}</h2>
            </NuxtLink>
        </CardHeader>
        <CardContent>
            <p class="text-gray-600 mb-2">{{ animal.animal_type }} - {{ animal.event_type }}</p>
            <p class="text-sm text-gray-500 mb-2">{{ $t('animal.lastSeen') }}: {{ $dateUtils.formatDate(animal.last_seen) }}</p>
        </CardContent>
        <CardFooter class="flex justify-between items-center">
            <Button :class="actionButtonVariant" @click="handleAction">
                {{ actionLabel }}
            </Button>
            <Button as-child variant="outline">
                <NuxtLink :to="`/animal/${animal.id}`">
                    {{ $t('animal.viewDetails') }}
                </NuxtLink>
            </Button>
        </CardFooter>
    </Card>
</template>

<script setup lang="ts">
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card'
import { Button } from '@/components/ui/button';
import type { AnimalDetail } from '#shared/types/AnimalFormData';
const props = defineProps<{
    animal: AnimalDetail;
}>();

const { $animalUtils, $dateUtils } = useNuxtApp();
const { t } = useI18n();

const isLost = computed(() => {
    const status = props.animal.status?.toLowerCase();
    const eventType = props.animal.event_type?.toLowerCase();
    return status === 'lost' || eventType === 'lost';
});
const actionButtonVariant = computed(() => (isLost.value ? 'bg-amber-600 hover:bg-amber-700' : 'bg-green-600 hover:bg-green-700'));
const actionLabel = computed(() => (isLost.value ? t('animal.reportFound') : t('animal.claimPet')));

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
