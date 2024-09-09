<template>
  <div class="max-w-2xl mx-auto">
    <h1 class="text-3xl font-bold mb-6 text-amber-950">{{ reportType === 'lost' ? 'Report a Lost Pet' : 'Report a Found Pet' }}</h1>
    <ReportForm :initialType="reportType" />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import ReportForm from '~/components/ReportForm.vue'

const route = useRoute()
const reportType = ref<'lost' | 'found'>('lost')

onMounted(() => {
  reportType.value = route.query.type === 'found' ? 'found' : 'lost'
})
</script>