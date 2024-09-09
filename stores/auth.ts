import { defineStore } from 'pinia';

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null as any | null,
  }),
  actions: {
    async login(email: string, password: string) {
      // Implement login logic here
    },
    async register(email: string, password: string) {
      // Implement register logic here
    },
    async logout() {
      // Implement logout logic here
    },
  },
  getters: {
    isLoggedIn: (state) => !!state.user,
  },
});