<template>
    <div>
        <h1 class="text-3xl font-bold mb-6">Found Animals</h1>
        <div v-if="status === 'pending'" class="text-center">Loading...</div>
        <div v-else-if="error" class="text-center text-red-600">Failed to load found animals. Please try again later.</div>
        <div v-else-if="!foundAnimals || foundAnimals.length === 0" class="text-center">No found animals reported.</div>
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

