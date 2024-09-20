import { computed } from 'vue';

export const useUser = () => {
    const session = useSupabaseSession();

    const isLoggedIn = computed(() => session.value?.user !== null);
    const userMeta = computed(() => session.value?.user ?? null);

    return {
        isLoggedIn,
        userMeta,
    };
};
