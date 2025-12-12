import type { AnimalDetail } from '#shared/types/AnimalFormData';

class AnimalUtils {
    static animalPhoto(animal: AnimalDetail): string {
        const size = '320/240';
        if (!animal.photo_url) {
            return `https://loremflickr.com/${size}/animal`;
        }
        return animal.photo_url;
    }
}

export default defineNuxtPlugin(nuxtApp => {
    return {
        provide: {
            animalUtils: AnimalUtils,
        },
    };
});
