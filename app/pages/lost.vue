<template>
    <div>
        <h1 class="text-3xl font-bold mb-6">Lost Animals</h1>
        <div v-if="status === 'pending'" class="text-center">Loading...</div>
        <div v-else-if="error" class="text-center text-red-600">Failed to load lost animals. Please try again later.</div>
        <div v-else-if="!lostAnimals || lostAnimals.length === 0" class="text-center">No lost animals found.</div>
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

