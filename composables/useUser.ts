import { computed } from 'vue';

export const useUser = () => {
    const session = useSupabaseSession();

    return {
        isLoggedIn: session.value !== null,
        userMeta: session.value?.user ?? null,
    };
};
