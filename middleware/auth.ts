export default defineNuxtRouteMiddleware(async (to, from) => {
    const user = useSupabaseUser();
    const { auth } = useSupabaseClient();

    // Kontrola, zda je uživatel přihlášen
    if (!user.value && to.path !== '/login' && to.path !== '/confirm') {
        // Uživatel není přihlášen a nenavštěvuje login nebo callback stránku
        return navigateTo('/login');
    }

    // Pokud je uživatel na login stránce a je již přihlášen, přesměruj ho
    if (user.value && to.path === '/login') {
        return navigateTo('/');
    }

    // Zpracování callback URL pro přihlášení
    if (to.path === '/confirm') {
        const { error } = await auth.getSession();
        if (error) {
            console.error('Chyba při získávání session:', error);
            return navigateTo('/login');
        }
        // Úspěšné přihlášení, přesměruj na hlavní stránku
        return navigateTo('/');
    }
});
