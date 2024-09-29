<template>
    <h1 class="text-4xl font-bold">Lada je 🐸</h1>
</template>

<script lang="ts" setup>
const supabase = useSupabaseClient();
const session = useSupabaseSession();
const user = useSupabaseUser();

const { data, error } = await supabase.from('animals').select('*').limit(4);

console.log(session, 'session');
console.log(user, 'user');
console.log(data, 'data');
console.log(error, 'error');
</script>
