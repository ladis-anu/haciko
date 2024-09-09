import { createClient } from '@supabase/supabase-js'

let supabase: ReturnType<typeof createClient> | null = null

export function initSupabase(runtimeConfig: any) {
  const supabaseUrl = runtimeConfig.public.NUXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = runtimeConfig.public.NUXT_PUBLIC_SUPABASE_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    console.error('Supabase URL and Anon Key must be provided')
    throw new Error('Supabase URL and Anon Key must be provided')
  }

  if (!supabase) {
    supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false
      },
      realtime: {
        params: {
          eventsPerSecond: 10
        }
      }
    })
  }

  return supabase
}

export function getSupabase() {
  if (!supabase) {
    throw new Error('Supabase client not initialized')
  }
  return supabase
}