<template>
    <Card class="overflow-hidden">
        <NuxtLink :to="`/animal/${animal.id}`" class="block">
            <img :src="$animalUtils.animalPhoto(animal)" :alt="displayName" class="h-48 w-full object-cover" />
        </NuxtLink>
        <CardHeader class="space-y-1">
            <NuxtLink :to="`/animal/${animal.id}`" class="block">
                <h2 class="text-xl font-semibold text-amber-950 hover:underline">
                    {{ displayName }}
                </h2>
            </NuxtLink>
            <p class="text-sm text-amber-900">
                {{ eventTypeLabel }} · {{ animalTypeLabel }}
            </p>
        </CardHeader>
        <CardContent class="space-y-3">
            <div class="grid grid-cols-2 gap-3 text-sm text-amber-900">
                <div>
                    <p class="text-xs uppercase tracking-wide text-amber-700">{{ $t('form.fields.event_date') }}</p>
                    <p>{{ formattedEventDate }}</p>
                </div>
                <div>
                    <p class="text-xs uppercase tracking-wide text-amber-700">{{ $t('form.fields.city') }}</p>
                    <p>{{ displayValue(animal.city) }}</p>
                </div>
                <div>
                    <p class="text-xs uppercase tracking-wide text-amber-700">{{ $t('form.fields.gender') }}</p>
                    <p>{{ genderLabel }}</p>
                </div>
                <div>
                    <p class="text-xs uppercase tracking-wide text-amber-700">{{ $t('form.fields.size') }}</p>
                    <p>{{ sizeLabel }}</p>
                </div>
            </div>
        </CardContent>
        <CardFooter class="flex justify-between gap-2">
            <Button :class="actionButtonVariant" class="flex-1" @click="handleAction">
                {{ actionLabel }}
            </Button>
            <Button as-child variant="outline" class="flex-1">
                <NuxtLink :to="`/animal/${animal.id}`">
                    {{ $t('animal.viewDetails') }}
                </NuxtLink>
            </Button>
        </CardFooter>
    </Card>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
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
const animalTypeLabel = computed(() => t(`animal.types.${props.animal.animal_type || 'other'}`));
const eventTypeLabel = computed(() => t(`animal.events.${props.animal.event_type || 'lost'}`));
const genderLabel = computed(() => t(`animal.genders.${props.animal.gender || 'unknown'}`));
const sizeLabel = computed(() => t(`animal.sizes.${props.animal.size || 'medium'}`));
const displayName = computed(() => props.animal.name || `${animalTypeLabel.value}`);
const formattedEventDate = computed(() =>
    props.animal.event_date ? $dateUtils.formatDate(props.animal.event_date) : t('common.notProvided'),
);

const displayValue = (value?: string | null) => {
    if (!value) return t('common.notProvided');
    const trimmed = value.trim();
    return trimmed.length ? trimmed : t('common.notProvided');
};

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
