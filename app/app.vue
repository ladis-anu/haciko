<template>
    <NuxtLoadingIndicator />
    <NuxtLayout>
        <NuxtPage />
    </NuxtLayout>
    <ToastHost />
</template>

<script setup lang="ts">
import { onMounted } from "vue";

onMounted(async () => {});
</script>

<style>
html,
body {
    height: 100%;
    margin: 0;
    padding: 0;
}

body {
    overflow-y: scroll;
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

.page-enter-active,
.page-leave-active {
    transition: all 0.4s;
}
.page-enter-from,
.page-leave-to {
    opacity: 0;
    /* filter: blur(1rem); */
}

.layout-enter-active,
.layout-leave-active {
    transition: all 0.4s;
}
.layout-enter-from,
.layout-leave-to {
    opacity: 0;
    /* filter: blur(1rem); */
}
</style>
