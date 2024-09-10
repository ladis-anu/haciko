import { defineStore } from 'pinia';
import { useSupabaseClient } from '#imports';

interface User {
  id: string
  email: string
  // Add other user properties as needed
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null as User | null,
  }),
  getters: {
    isLoggedIn: (state) => !!state.user,
    username: (state) => state.user?.email?.split('@')[0] || '',
  },
  actions: {
    async fetchUser() {
      const supabase = useSupabaseClient();
      const { data } = await supabase.auth.getUser();
      this.user = data.user;
    },
    async logout() {
      const supabase = useSupabaseClient();
      await supabase.auth.signOut();
      this.user = null;
    },
  },
});