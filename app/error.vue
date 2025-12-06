<template>
    <div class="mt-7 max-w-sm mx-auto text-center card">
        <p class="mt-7 text-8xl font-bold">{{ error.statusCode }}</p>
        <p class="mt-7 text-5xl">{{ error.message }}</p>
        <button class="my-7 text-red-800" @click="handleError">Go Home...</button>
    </div>
</template>

<script setup>
defineProps({
    error: Object,
});

const handleError = () => clearError({ redirect: '/' });
</script>
