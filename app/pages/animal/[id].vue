<template>
    <div v-if="animal" class="mx-auto mt-8 max-w-4xl space-y-6">
        <div class="space-y-3">
            <h1 class="text-3xl font-bold text-amber-950">{{ displayName }}</h1>
            <p class="text-amber-900">
                {{ eventTypeLabel }} · {{ animalTypeLabel }}
            </p>
        </div>

        <img :src="$animalUtils.animalPhoto(animal)" :alt="displayName" class="w-full aspect-[2/1] rounded-lg object-cover" />

        <Card>
            <CardHeader>
                <CardTitle>{{ $t('pages.animal.details') }}</CardTitle>
            </CardHeader>
            <CardContent class="grid gap-4 md:grid-cols-2">
                <div>
                    <p class="text-xs uppercase tracking-wide text-amber-700">{{ $t('form.fields.event_date') }}</p>
                    <p class="text-amber-900">{{ formattedEventDate }}</p>
                </div>
                <div>
                    <p class="text-xs uppercase tracking-wide text-amber-700">{{ $t('pages.animal.lastSeen') }}</p>
                    <p class="text-amber-900">{{ formattedLastSeen }}</p>
                </div>
                <div>
                    <p class="text-xs uppercase tracking-wide text-amber-700">{{ $t('form.fields.gender') }}</p>
                    <p class="text-amber-900">{{ genderLabel }}</p>
                </div>
                <div>
                    <p class="text-xs uppercase tracking-wide text-amber-700">{{ $t('form.fields.size') }}</p>
                    <p class="text-amber-900">{{ sizeLabel }}</p>
                </div>
                <div>
                    <p class="text-xs uppercase tracking-wide text-amber-700">{{ $t('form.fields.color') }}</p>
                    <p class="text-amber-900">{{ displayValue(animal.color) }}</p>
                </div>
                <div>
                    <p class="text-xs uppercase tracking-wide text-amber-700">{{ $t('form.fields.age') }}</p>
                    <p class="text-amber-900">{{ displayValue(animal.age?.toString()) }}</p>
                </div>
            </CardContent>
        </Card>

        <Card>
            <CardHeader>
                <CardTitle>{{ $t('pages.animal.location') }}</CardTitle>
            </CardHeader>
            <CardContent class="grid gap-4 md:grid-cols-2">
                <div>
                    <p class="text-xs uppercase tracking-wide text-amber-700">{{ $t('form.fields.city') }}</p>
                    <p class="text-amber-900">{{ displayValue(animal.city) }}</p>
                </div>
                <div>
                    <p class="text-xs uppercase tracking-wide text-amber-700">{{ $t('form.fields.street') }}</p>
                    <p class="text-amber-900">{{ displayValue(animal.street) }}</p>
                </div>
                <div>
                    <p class="text-xs uppercase tracking-wide text-amber-700">{{ $t('form.fields.zip') }}</p>
                    <p class="text-amber-900">{{ displayValue(animal.zip) }}</p>
                </div>
                <div>
                    <p class="text-xs uppercase tracking-wide text-amber-700">{{ $t('form.fields.region_id') }}</p>
                    <p class="text-amber-900">{{ displayValue(regionName) }}</p>
                </div>
                <div>
                    <p class="text-xs uppercase tracking-wide text-amber-700">{{ $t('form.fields.district_id') }}</p>
                    <p class="text-amber-900">{{ displayValue(districtName) }}</p>
                </div>
            </CardContent>
        </Card>

        <Card>
            <CardHeader>
                <CardTitle>{{ $t('pages.animal.contact') }}</CardTitle>
            </CardHeader>
            <CardContent class="grid gap-4 md:grid-cols-2">
                <div>
                    <p class="text-xs uppercase tracking-wide text-amber-700">{{ $t('form.fields.full_name') }}</p>
                    <p class="text-amber-900">{{ displayValue(animal.full_name) }}</p>
                </div>
                <div>
                    <p class="text-xs uppercase tracking-wide text-amber-700">{{ $t('form.fields.email') }}</p>
                    <div class="flex items-center gap-2">
                        <p class="text-amber-900">{{ displayValue(animal.email) }}</p>
                        <Button
                            v-if="animal.email"
                            variant="outline"
                            class="h-8 px-3 text-xs"
                            @click="copyToClipboard('email', animal.email)">
                            {{ $t('common.copy') }}
                        </Button>
                    </div>
                </div>
                <div>
                    <p class="text-xs uppercase tracking-wide text-amber-700">{{ $t('form.fields.phone') }}</p>
                    <div class="flex items-center gap-2">
                        <p class="text-amber-900">{{ displayValue(animal.phone) }}</p>
                        <Button
                            v-if="animal.phone"
                            variant="outline"
                            class="h-8 px-3 text-xs"
                            @click="copyToClipboard('phone', animal.phone)">
                            {{ $t('common.copy') }}
                        </Button>
                    </div>
                </div>
            </CardContent>
        </Card>

        <div class="flex flex-wrap gap-3">
            <Button :class="actionButtonVariant" @click="handleAction">
                {{ actionLabel }}
            </Button>
            <Button variant="outline" @click="navigateTo('/report')">
                {{ $t('nav.report') }}
            </Button>
        </div>
    </div>
    <div v-else-if="status === 'pending'" class="mt-8 text-center">{{ $t('common.loading') }}</div>
    <div v-else class="mt-8 text-center text-red-600">{{ $t('pages.animal.notFound') }}</div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import type { AnimalDetail } from '#shared/types/AnimalFormData';
import type { District } from '#shared/types/District';
import type { Region } from '#shared/types/Region';

const { $animalUtils, $dateUtils } = useNuxtApp();
const route = useRoute();
const supabase = useSupabaseClient();
const { t } = useI18n();

const { data: animal, status } = await useAsyncData<AnimalDetail | null>(`animal-${route.params.id}`, async () => {
    const { data, error } = await supabase.from('animal').select('*').eq('id', route.params.id).single();
    if (error) throw error;
    return data;
});

const { data: regions } = await useFetch<Region[]>('/api/region');
const { data: districts } = await useFetch<District[]>('/api/district');

const animalTypeLabel = computed(() => {
    if (!animal.value) return t('common.notProvided');
    return t(`animal.types.${animal.value.animal_type || 'other'}`);
});
const eventTypeLabel = computed(() => {
    if (!animal.value) return t('common.notProvided');
    return t(`animal.events.${animal.value.event_type || 'lost'}`);
});
const genderLabel = computed(() => {
    if (!animal.value) return t('common.notProvided');
    return t(`animal.genders.${animal.value.gender || 'unknown'}`);
});
const sizeLabel = computed(() => {
    if (!animal.value) return t('common.notProvided');
    return t(`animal.sizes.${animal.value.size || 'medium'}`);
});
const displayName = computed(() => animal.value?.name || animalTypeLabel.value);
const formattedEventDate = computed(() =>
    animal.value?.event_date ? $dateUtils.formatDate(animal.value.event_date) : t('common.notProvided'),
);
const formattedLastSeen = computed(() =>
    animal.value?.last_seen ? $dateUtils.formatDate(animal.value.last_seen) : t('common.notProvided'),
);
const actionButtonVariant = computed(() => (animal.value?.event_type === 'lost' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-green-600 hover:bg-green-700'));
const actionLabel = computed(() => (animal.value?.event_type === 'lost' ? t('animal.reportFound') : t('animal.claimPet')));
const regionName = computed(() => {
    if (!animal.value?.region_id) return t('common.notProvided');
    const region = regions.value?.find((item) => item.id === animal.value?.region_id);
    return region?.name || animal.value.region_id.toString();
});
const districtName = computed(() => {
    if (!animal.value?.district_id) return t('common.notProvided');
    const district = districts.value?.find((item) => item.id === animal.value?.district_id);
    return district?.name || animal.value.district_id.toString();
});

const { showToast } = useToast();

const displayValue = (value?: string | null) => {
    if (!value) return t('common.notProvided');
    const trimmed = value.trim();
    return trimmed.length ? trimmed : t('common.notProvided');
};

function handleAction() {
    if (!animal.value) return;
    const actionType = animal.value.event_type === 'lost' ? 'found' : 'claim';
    void navigateTo({
        path: '/report',
        query: {
            type: animal.value.event_type === 'lost' ? 'found' : 'lost',
            animalId: animal.value.id.toString(),
            action: actionType,
        },
    });
}

async function copyToClipboard(field: 'email' | 'phone', value: string) {
    if (!import.meta.client) return;
    if (!value) return;
    try {
        await navigator.clipboard.writeText(value);
        showToast({
            title: t('common.copied'),
            description: field === 'email' ? t('form.fields.email') : t('form.fields.phone'),
            variant: 'success',
        });
    } catch (error) {
        console.error('Failed to copy to clipboard:', error);
        showToast({
            title: t('common.copyFailed'),
            description: t('common.tryAgain'),
            variant: 'error',
        });
    }
}
</script>
