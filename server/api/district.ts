// /server/api/breeds.ts
import { serverSupabaseClient } from '#supabase/server';
import type { District } from '~/types/District';

export default defineEventHandler(async event => {
    try {
        const client = await serverSupabaseClient(event);
        const { data, error } = await client.from('district').select('*');

        if (error) {
            throw error;
        }

        // const districts: District[] = (data as District[]).map(district => ({
        const districts: District[] = (<District[]>data).map(district => ({
            id: district.id,
            name: district.name,
            region_id: district.region_id,
        }));

        return districts;
    } catch (error) {
        console.error('Error fetching districts:', error);
        return createError({
            statusCode: 500,
            statusMessage: 'Nepodařilo se načíst kraje.',
        });
    }
});
