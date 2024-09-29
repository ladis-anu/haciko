// /server/api/breedsMockup.ts
import type { AnimalBreed } from '~/types/AnimalBreed';

export default defineEventHandler(async event => {
    // TODO: supabase + API endpoint

    const breeds: AnimalBreed[] = [
        { id: 1, name: 'Labrador', animal_type: 'dog' },
        { id: 2, name: 'Siamská', animal_type: 'cat' },
        { id: 45, name: 'Senegalský', animal_type: 'bird' },
    ];

    return breeds;
});
