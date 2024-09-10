<template>
  <div id="app-wrapper" class="flex flex-col min-h-screen bg-tussock-50">
    <MainNavigation />
    <main class="flex-grow">
      <div class="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        <NuxtPage />
      </div>
    </main>
    <footer class="bg-tussock-800 border-t border-tussock-700">
      <div class="max-w-7xl mx-auto py-4 px-4 sm:px-6 lg:px-8 text-center text-sm text-tussock-200">
        Pet Finder ©{{ new Date().getFullYear() }} Created by Your Team
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { useAuthStore } from '~/stores/auth'

const authStore = useAuthStore()

onMounted(async () => {
  await authStore.fetchUser()
})
</script>

<style>
html, body {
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
