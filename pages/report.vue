<template>
    <div class="max-w-2xl mx-auto">
        <h1 class="text-3xl font-bold mb-6 text-amber-950">{{ eventType === 'lost' ? 'Report a Lost Pet' : 'Report a Found Pet' }}</h1>
        <ReportForm v-if="!isReview" :initialType="eventType" @moveToReview="handleMoveToReview" />
        <ReviewForm v-else :formData="reviewData" @confirm="confirmSubmission" @edit="editForm" />
    </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';

const route = useRoute();
const router = useRouter();

const eventType = ref('lost');
const isReview = ref(false);
const reviewData = ref(null);

onMounted(() => {
    eventType.value = route.query.type === 'found' ? 'found' : 'lost';
});

function handleMoveToReview(formData) {
    reviewData.value = formData;
    isReview.value = true;
}

function editForm() {
    isReview.value = false;
}

async function confirmSubmission() {
    const supabase = getSupabase();
    try {
        const { data, error } = await supabase.from('animal_reports').insert([reviewData.value]);

        if (error) {
            throw error;
        }

        console.log('Report submitted successfully!', data);
        navigateTo('/dashboard');
    } catch (error) {
        console.error('Error submitting report:', error);
    }
}
</script>
