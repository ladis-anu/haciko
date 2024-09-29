<template>
    <div class="max-w-2xl mx-auto">
        <h1 class="text-3xl font-bold mb-6 text-amber-950">{{ reportType === 'lost' ? 'Report a Lost Pet' : 'Report a Found Pet' }}</h1>
        <ReportForm v-if="!isReview" :initialType="reportType" @moveToReview="handleMoveToReview" />
        <ReviewForm v-else :formData="reviewData" @confirm="confirmSubmission" @edit="editForm" />
    </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import ReportForm from '~/components/ReportForm.vue';
import ReviewForm from '~/components/ReviewForm.vue';

const route = useRoute();
const router = useRouter();

const reportType = ref('lost');
const isReview = ref(false);
const reviewData = ref(null);

onMounted(() => {
    reportType.value = route.query.type === 'found' ? 'found' : 'lost';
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
        // Add the listing to Supabase table
        const { data, error } = await supabase.from('animal_reports').insert([reviewData.value]);

        if (error) throw error;

        console.log('Report submitted successfully!');

        // Redirect to user's dashboard or show the listing on the web
        router.push('/dashboard');
    } catch (error) {
        console.error('Error submitting report:', error);
        // Show error message to the user
    }
}
</script>
