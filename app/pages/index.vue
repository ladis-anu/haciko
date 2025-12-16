<template>
    <div>
        <h1 class="text-3xl font-bold mb-6">{{ $t('pages.index.title') }}</h1>
        <div class="grid gap-6 md:grid-cols-3 mb-12">
            <div v-for="card in cards" :key="card.title" class="bg-white shadow rounded-lg p-6">
                <h2 class="text-xl font-semibold mb-2">{{ card.title }}</h2>
                <p class="text-sm text-gray-600 mb-4">{{ card.subtitle }}</p>
                <p class="mb-4">{{ card.description }}</p>
                <button @click="card.action" class="w-full bg-amber-950 text-white px-4 py-2 rounded hover:bg-amber-900 transition duration-200">
                    {{ card.actionText }}
                </button>
            </div>
        </div>

        <div class="mb-12">
            <div class="flex justify-between items-center mb-4">
                <h2 class="text-2xl font-bold">{{ $t('pages.index.recentlyLost') }}</h2>
                <NuxtLink to="/lost" class="text-amber-950 hover:text-amber-900 transition duration-200">{{ $t('pages.index.seeAllLost') }}</NuxtLink>
            </div>
            <div class="grid gap-4 md:grid-cols-3">
                <AnimalCard v-for="animal in recentLostAnimals" :key="animal.id" :animal="animal" />
            </div>
        </div>

        <div>
            <div class="flex justify-between items-center mb-4">
                <h2 class="text-2xl font-bold">{{ $t('pages.index.recentlyFound') }}</h2>
                <NuxtLink to="/found" class="text-amber-950 hover:text-amber-900 transition duration-200">{{ $t('pages.index.seeAllFound') }}</NuxtLink>
            </div>
            <div class="grid gap-4 md:grid-cols-3">
                <AnimalCard v-for="animal in recentFoundAnimals" :key="animal.id" :animal="animal" />
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import type { AnimalDetail } from '#shared/types/AnimalFormData';

const router = useRouter();
const supabase = useSupabaseClient();

const { t } = useI18n();

const cards = computed(() => [
    {
        title: t('pages.index.cards.reportLost.title'),
        subtitle: t('pages.index.cards.reportLost.subtitle'),
        description: t('pages.index.cards.reportLost.description'),
        actionText: t('pages.index.cards.reportLost.actionText'),
        action: () => router.push('/report?type=lost'),
    },
    {
        title: t('pages.index.cards.reportFound.title'),
        subtitle: t('pages.index.cards.reportFound.subtitle'),
        description: t('pages.index.cards.reportFound.description'),
        actionText: t('pages.index.cards.reportFound.actionText'),
        action: () => router.push('/report?type=found'),
    },
    {
        title: t('pages.index.cards.browse.title'),
        subtitle: t('pages.index.cards.browse.subtitle'),
        description: t('pages.index.cards.browse.description'),
        actionText: t('pages.index.cards.browse.actionText'),
        action: () => router.push('/browse'),
    },
]);

const recentLostAnimals = ref<AnimalDetail[]>([]);
const recentFoundAnimals = ref<AnimalDetail[]>([]);

onMounted(async () => {
    try {
        const { data: lostData, error: lostError } = await supabase.from('animal').select('*').eq('event_type', 'lost').order('created', { ascending: false }).limit(3);

        if (lostError) throw lostError;
        recentLostAnimals.value = lostData;

        const { data: foundData, error: foundError } = await supabase.from('animal').select('*').eq('event_type', 'found').order('created', { ascending: false }).limit(3);

        if (foundError) throw foundError;
        recentFoundAnimals.value = foundData;
    } catch (error) {
        console.error('Error fetching recent animals:', error);
    }
});
</script>
