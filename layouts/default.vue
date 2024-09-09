<template>
  <div class="min-h-screen bg-amber-50">
    <header class="bg-amber-950 shadow">
      <div class="max-w-7xl mx-auto py-4 px-4 sm:px-6 lg:px-8 flex justify-between items-center">
        <NuxtLink to="/" class="font-bold text-xl text-amber-50">Pet Finder</NuxtLink>
        <nav class="flex gap-6">
          <NuxtLink to="/" class="text-sm font-medium text-amber-200 hover:text-amber-50 transition duration-150">Home</NuxtLink>
          <NuxtLink to="/lost" class="text-sm font-medium text-amber-200 hover:text-amber-50 transition duration-150">Lost Animals</NuxtLink>
          <NuxtLink to="/found" class="text-sm font-medium text-amber-200 hover:text-amber-50 transition duration-150">Found Animals</NuxtLink>
          <NuxtLink to="/report" class="text-sm font-medium text-amber-200 hover:text-amber-50 transition duration-150">Report</NuxtLink>
          <template v-if="!user">
            <NuxtLink to="/login" class="text-sm font-medium text-amber-200 hover:text-amber-50 transition duration-150">Login</NuxtLink>
            <NuxtLink to="/register" class="text-sm font-medium text-amber-200 hover:text-amber-50 transition duration-150">Register</NuxtLink>
          </template>
          <template v-else>
            <NuxtLink to="/dashboard" class="text-sm font-medium text-amber-200 hover:text-amber-50 transition duration-150">Dashboard</NuxtLink>
            <button @click="handleLogout" class="text-sm font-medium text-amber-200 hover:text-amber-50 transition duration-150">Logout</button>
          </template>
        </nav>
      </div>
    </header>
    <main class="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
      <slot />
    </main>
    <footer class="bg-amber-950 border-t border-amber-900">
      <div class="max-w-7xl mx-auto py-4 px-4 sm:px-6 lg:px-8 text-center text-sm text-amber-200">
        Pet Finder ©{{ new Date().getFullYear() }} Created by Your Team
      </div>
    </footer>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useSupabaseClient, useRouter } from '#imports'

const supabase = useSupabaseClient()
const router = useRouter()
const user = ref(null)

onMounted(async () => {
  const { data: { user: currentUser }, error } = await supabase.auth.getUser()
  if (!error) {
    user.value = currentUser
  }
})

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