<template>
    <div>
        <h1 class="text-3xl font-bold mb-6">{{ $t('pages.found.title') }}</h1>
        <div v-if="status === 'pending'" class="text-center">{{ $t('common.loading') }}</div>
        <div v-else-if="error" class="text-center text-red-600">{{ $t('pages.found.loadFailed') }}</div>
        <div v-else-if="!foundAnimals || foundAnimals.length === 0" class="text-center">{{ $t('pages.found.empty') }}</div>
        <div v-else class="grid gap-4 md:grid-cols-3">
            <AnimalCard v-for="animal in foundAnimals" :key="animal.id" :animal="animal" />
        </div>
    </div>
</template>

<script setup>
const supabase = useSupabaseClient();

const { data: foundAnimals, status, error } = await useAsyncData('found-animals', async () => {
    const { data, error } = await supabase.from('animal').select('*').eq('event_type', 'found');
    if (error) throw error;
    return data;
});
</script>

