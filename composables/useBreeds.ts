import { ref, type Ref } from 'vue';
import { useAsyncData } from '#app';
import type { AnimalBreed } from '~/types/AnimalBreed';

export function useBreeds() {
    const breeds: Ref<AnimalBreed[]> = ref([]);

    async function fetchBreeds() {
        const { data } = await useAsyncData('breeds', () => $fetch('/api/breeds'));
        breeds.value = data.value as AnimalBreed[];
    }

    return {
        breeds,
        fetchBreeds,
    };
}
