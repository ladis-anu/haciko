class DateUtils {
    static formatDate(dateString: string): string {
        return new Date(dateString).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
        });
    }
}

export default defineNuxtPlugin(nuxtApp => {
    return {
        provide: {
            dateUtils: DateUtils,
        },
    };
});
