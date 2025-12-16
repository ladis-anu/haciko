<template>
    <div v-if="animal" class="max-w-2xl mx-auto mt-8">
        <h1 class="text-3xl font-bold mb-4">{{ animal.name }}</h1>
        <img :src="$animalUtils.animalPhoto(animal)" :alt="animal.name" class="w-full aspect-[2/1] object-cover rounded-lg mb-4" />
        <div class="bg-white shadow rounded-lg p-6">
            <p><strong>{{ $t('pages.animal.type') }}:</strong> {{ animal.animal_type }}</p>
            <p><strong>{{ $t('pages.animal.status') }}:</strong> {{ animal.event_type }}</p>
            <p><strong>{{ $t('pages.animal.lastSeen') }}:</strong> {{ $dateUtils.formatDate(animal.last_seen) }}</p>
        </div>
        <div class="mt-4">
            <button :class="['px-4 py-2 rounded text-white text-sm font-medium', animal.status === 'Lost' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-green-600 hover:bg-green-700']" @click="handleAction">
                {{ animal.status === 'Lost' ? $t('animal.reportFound') : $t('animal.claimPet') }}
            </button>
        </div>

        <div>
            <div>DEBUG</div>
            <pre>{{ animal }}</pre>
        </div>
    </div>
    <div v-else-if="status === 'pending'" class="text-center mt-8">{{ $t('common.loading') }}</div>
    <div v-else class="text-center mt-8 text-red-600">{{ $t('pages.animal.notFound') }}</div>
</template>

<script setup>
const { $animalUtils, $dateUtils } = useNuxtApp();
const route = useRoute();
const supabase = useSupabaseClient();

const { data: animal, status, error } = await useAsyncData(`animal-${route.params.id}`, async () => {
    const { data, error } = await supabase.from('animal').select('*').eq('id', route.params.id).single();
    if (error) throw error;
    return data;
});

function handleAction() {
    // Implement the action logic here (e.g., reporting found or claiming pet)
    console.log(`${animal.value.status === 'Lost' ? 'Reporting found' : 'Claiming'} animal with ID: ${animal.value.id}`);
}
</script>

