<template>
    <div>
        <h1 class="text-3xl font-bold mb-6">{{ $t('pages.lost.title') }}</h1>
        <div v-if="status === 'pending'" class="text-center">{{ $t('common.loading') }}</div>
        <div v-else-if="error" class="text-center text-red-600">{{ $t('pages.lost.loadFailed') }}</div>
        <div v-else-if="!lostAnimals || lostAnimals.length === 0" class="text-center">{{ $t('pages.lost.empty') }}</div>
        <div v-else class="grid gap-4 md:grid-cols-3">
            <AnimalCard v-for="animal in lostAnimals" :key="animal.id" :animal="animal" />
        </div>
    </div>
</template>

<script setup>
const supabase = useSupabaseClient();

const { data: lostAnimals, status, error } = await useAsyncData('lost-animals', async () => {
    const { data, error } = await supabase.from('animal').select('*').eq('event_type', 'lost');
    if (error) throw error;
    return data;
});
</script>

