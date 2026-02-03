<template>
    <div class="max-w-2xl mx-auto">
        <h1 class="text-3xl font-bold mb-6 text-amber-950">{{ eventType === 'lost' ? $t('pages.report.titleLost') : $t('pages.report.titleFound') }}</h1>
        <div
            v-if="submissionMessage"
            class="mb-6 rounded-md border px-4 py-3 text-sm"
            :class="
                submissionState === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-900'
            ">
            <p ref="feedbackRef">{{ submissionMessage }}</p>
            <div v-if="submissionState === 'success'" class="mt-3 flex flex-wrap gap-2">
                <Button class="bg-amber-950 hover:bg-amber-900" @click="navigateTo('/dashboard')">
                    {{ $t('pages.report.goToDashboard') }}
                </Button>
                <Button variant="outline" class="border-amber-600 text-amber-900 hover:bg-amber-50" @click="resetForm">
                    {{ $t('pages.report.submitAnother') }}
                </Button>
            </div>
        </div>
        <div v-else-if="submissionState === 'submitting'" class="mb-6 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {{ $t('pages.report.submitting') }}
        </div>
        <ReportForm v-if="!isReview" :savedFormData="reviewData" :initialType="eventType" @moveToReview="handleMoveToReview" />
        <ReviewForm
            v-else
            :formData="reviewData"
            :isSubmitting="submissionState === 'submitting'"
            @confirm="confirmSubmission"
            @edit="editForm" />
    </div>
</template>

<script setup lang="ts">
import { nextTick, ref, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import type { AnimalFormData } from '#shared/types/AnimalFormData';
import { Button } from '@/components/ui/button';

const { t } = useI18n();

const route = useRoute();
const eventType = ref('lost');
const isReview = ref(false);
const reviewData = ref<AnimalFormData | null>(null);
const submissionState = ref<'idle' | 'submitting' | 'success' | 'error'>('idle');
const submissionMessage = ref<string | null>(null);
const feedbackRef = ref<HTMLElement | null>(null);

onMounted(() => {
    eventType.value = route.query.type === 'found' ? 'found' : 'lost';
});

function handleMoveToReview(formData: AnimalFormData) {
    reviewData.value = formData;
    isReview.value = true;
    submissionState.value = 'idle';
    submissionMessage.value = null;
}

function editForm(formData: AnimalFormData) {
    reviewData.value = formData;
    isReview.value = false;
    submissionState.value = 'idle';
    submissionMessage.value = null;
}

async function confirmSubmission(formData: AnimalFormData) {
    const supabase = useSupabaseClient();
    submissionState.value = 'submitting';
    submissionMessage.value = null;
    try {
        console.log('Submitting data:', JSON.stringify(formData, null, 2)); // Log the data being submitted

        let photoPath = null;
        if (formData.photo_file instanceof File) {
            const uniqueToken = crypto.randomUUID();
            const { data: uploadData, error: uploadError } = await supabase.storage.from('photo').upload(uniqueToken, formData.photo_file);

            if (uploadError) {
                console.error('Error uploading photo:', uploadError);
                throw new Error(`Error uploading photo: ${uploadError.message}`);
            }

            if (uploadData) {
                const { data: urlData } = supabase.storage.from('photo').getPublicUrl(uploadData.path);
                console.log('urlData', urlData);
                photoPath = urlData.publicUrl;
            }
        }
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
                photo_url: photoPath,
            },
        ]);

        if (supabaseError) {
            console.error('Supabase error:', supabaseError);
            const errorMessage = supabaseError.message || (supabaseError.details ? JSON.stringify(supabaseError.details) : 'Unknown Supabase error');
            throw new Error(`Supabase error: ${errorMessage}`);
        }

        submissionState.value = 'success';
        submissionMessage.value = t('pages.report.submitSuccess');
        clearStoredForm();
        //navigateTo('/dashboard');
        await nextTick();
        feedbackRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) {
        console.error('Error submitting report:', error);
        submissionState.value = 'error';
        submissionMessage.value = t('pages.report.submitError');
        await nextTick();
        feedbackRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}

function resetForm() {
    reviewData.value = null;
    isReview.value = false;
    submissionState.value = 'idle';
    submissionMessage.value = null;
}

function clearStoredForm() {
    const storedForm = useState<AnimalFormData | null>('reportFormData', () => null);
    storedForm.value = null;
}
</script>
