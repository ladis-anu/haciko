// /server/api/breeds.ts
import { serverSupabaseClient } from '#supabase/server';
import type { Region } from '~/types/Region';

export default defineEventHandler(async event => {
    try {
        const client = await serverSupabaseClient(event);
        const { data, error } = await client.from('region').select('*');

        if (error) {
            throw error;
        }

        const regions: Region[] = (<Region[]>data).map(region => ({
            id: region.id,
            name: region.name,
        }));

        return regions;
    } catch (error) {
        console.error('Error fetching regions:', error);
        return createError({
            statusCode: 500,
            statusMessage: 'Nepodařilo se načíst okresy.',
        });
    }
});
