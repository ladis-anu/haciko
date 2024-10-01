<template>
    <NuxtLoadingIndicator />
    <NuxtLayout>
        <NuxtPage />
    </NuxtLayout>
</template>

<script setup lang="ts">
import { onMounted } from 'vue';

onMounted(async () => {});
</script>

<style>
html,
body {
    height: 100%;
    margin: 0;
    padding: 0;
}

#__nuxt {
    min-height: 100%;
    display: flex;
    flex-direction: column;
}

#app-wrapper {
    flex: 1;
    display: flex;
    flex-direction: column;
}
</style>
