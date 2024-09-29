// /server/api/breeds.ts
import { serverSupabaseClient } from '#supabase/server';
import type { AnimalBreed } from '~/types/AnimalBreed';
import type { AnimalType } from '~/types/AnimalType';

export default defineEventHandler(async event => {
    try {
        const client = await serverSupabaseClient(event);

        const { data, error } = await client.from('breeds').select('id, name, animal_type');

        if (error) {
            throw error;
        }

        const breeds: AnimalBreed[] = data.map(breed => ({
            id: breed.id,
            name: breed.name,
            animal_type: <AnimalType>breed.animal_type /*as AnimalType*/,
        }));

        return breeds;
    } catch (error) {
        console.error('Error fetching breeds:', error);
        return createError({
            statusCode: 500,
            statusMessage: 'Nepodařilo se načíst plemena.',
        });
    }
});
