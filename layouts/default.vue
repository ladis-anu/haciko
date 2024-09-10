<template>
  <div class="layout-wrapper">
    <header class="bg-tussock-800 text-tussock-50">
      <div class="max-w-7xl mx-auto py-4 px-4 sm:px-6 lg:px-8 flex justify-between items-center">
        <NuxtLink to="/" class="font-bold text-xl text-tussock-50">Pet Finder</NuxtLink>
        <nav class="flex gap-6">
          <NuxtLink to="/" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">Home</NuxtLink>
          <NuxtLink to="/lost" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">Lost Animals</NuxtLink>
          <NuxtLink to="/found" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">Found Animals</NuxtLink>
          <NuxtLink to="/report" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">Report</NuxtLink>
          <template v-if="!user">
            <NuxtLink to="/login" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">Login</NuxtLink>
            <NuxtLink to="/register" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">Register</NuxtLink>
          </template>
          <template v-else>
            <NuxtLink to="/dashboard" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">Dashboard</NuxtLink>
            <button @click="handleLogout" class="text-sm font-medium text-tussock-200 hover:text-tussock-50 transition duration-150">Logout</button>
          </template>
        </nav>
      </div>
    </header>
    <main>
      <div class="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        <slot />
      </div>
    </main>
    <footer ref="footerRef" class="bg-tussock-800 border-t border-tussock-700">
      <div class="max-w-7xl mx-auto py-4 px-4 sm:px-6 lg:px-8 text-center text-sm text-tussock-200">
        Pet Finder ©{{ new Date().getFullYear() }} Created by Your Team
      </div>
    </footer>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useSupabaseClient, useRouter } from '#imports'

const supabase = useSupabaseClient()
const router = useRouter()
const user = ref(null)
const footerRef = ref(null)

onMounted(async () => {
  const { data: { user: currentUser }, error } = await supabase.auth.getUser()
  if (!error) {
    user.value = currentUser
  }
  
  updateMainHeight()
  window.addEventListener('resize', updateMainHeight)
})

onUnmounted(() => {
  window.removeEventListener('resize', updateMainHeight)
})

const updateMainHeight = () => {
  if (footerRef.value) {
    const footerHeight = footerRef.value.offsetHeight
    document.documentElement.style.setProperty('--footer-height', `${footerHeight}px`)
  }
}

const handleLogout = async () => {
  try {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
    user.value = null
    router.push('/')
  } catch (error) {
    console.error('Error logging out:', error)
  }
}
</script>

<style scoped>
.layout-wrapper {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  background-color: #f9f6ed; /* tussock-50 */
}

header {
  height: var(--header-height);
  flex-shrink: 0;
}

main {
  flex: 1 0 auto;
  min-height: calc(100vh - var(--header-height) - var(--footer-height, 0px));
}

footer {
  flex-shrink: 0;
}
</style>