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

function editForm(formData) {
    isReview.value = false;
    console.log(formData);
}

async function confirmSubmission(formData) {
    const supabase = useSupabaseClient();
    try {
        // const { data, error } = await supabase.from('animal_reports').insert([reviewData.value]);

        console.log('Submitting data:', JSON.stringify(formData, null, 2)); // Log the data being submitted
        const { error: supabaseError } = await supabase.from('animal').insert([
            {
                name: formData.name,
                animal_type: formData.animal_type,
                event_type: formData.event_type,
                event_date: formData.event_date,
                last_seen: formData.event_date,
                breed_id: formData.breed_id,
                gender: formData.gender,
                color: formData.color,
                age: formData.age,
                size: formData.size,
                region_id: formData.region_id,
                district_id: formData.district_id,
                city: formData.city,
                street: formData.street,
                zip: formData.zip,
                full_name: formData.full_name,
                email: formData.email,
                phone: formData.phone,
            },
        ]); // Wrap in an array

        if (supabaseError) {
            console.error('Supabase error:', supabaseError);
            const errorMessage = supabaseError.message || (supabaseError.details ? JSON.stringify(supabaseError.details) : 'Unknown Supabase error');
            throw new Error(`Supabase error: ${errorMessage}`);
        }

        navigateTo('/dashboard');
    } catch (error) {
        console.error('Error submitting report:', error);
        alert('Error submitting report look to dev console');
    }
}
</script>
