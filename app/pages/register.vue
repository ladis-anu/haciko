<template>
  <div class="max-w-md mx-auto mt-10">
    <h1 class="text-2xl font-bold mb-5">{{ $t('pages.register.title') }}</h1>
    <form @submit.prevent="register" class="space-y-4">
      <div>
        <label for="email" class="block mb-1">{{ $t('auth.email') }}</label>
        <input v-model="email" type="email" id="email" required class="w-full p-2 border rounded">
      </div>
      <div>
        <label for="password" class="block mb-1">{{ $t('auth.password') }}</label>
        <input v-model="password" type="password" id="password" required class="w-full p-2 border rounded">
      </div>
      <button type="submit" class="w-full bg-amber-950 text-white p-2 rounded hover:bg-amber-900">{{ $t('pages.register.submit') }}</button>
    </form>
    <p v-if="errorMessage" class="mt-4 text-red-600">{{ errorMessage }}</p>
    <p v-if="successMessage" class="mt-4 text-green-600">{{ successMessage }}</p>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useSupabaseClient, useRouter } from '#imports'

const { t } = useI18n();

const email = ref('')
const password = ref('')
const errorMessage = ref('')
const successMessage = ref('')
const supabase = useSupabaseClient()
const router = useRouter()

const register = async () => {
  try {
    const { data, error } = await supabase.auth.signUp({
      email: email.value,
      password: password.value,
    })
    if (error) throw error
    console.log('Registration successful', data)
    successMessage.value = t('pages.register.success')
    setTimeout(() => router.push('/login'), 3000)
  } catch (error) {
    console.error('Registration failed:', error.message)
    errorMessage.value = error.message
  }
}
</script>