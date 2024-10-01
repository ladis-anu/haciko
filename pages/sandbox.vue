<template>
    <h1 class="text-4xl font-bold">FROG SADNDBOX 🐸</h1>

    <SvgoDog :fontControlled="false" class="w-10 h-10 text-green-500" /> <br />
    <SvgoSharkTest class="w-10 h-10 text-blue-500" /> <br />
    <div class="bg-orange-500 w-10 h-10"></div>
    <hr />

    <button @click="setLocale('cs')">cs</button>
    |
    <button @click="setLocale('en')">en</button>
    | =======> {{ $t('welcome') }}
</template>

<script lang="ts" setup>
const supabase = useSupabaseClient();
const session = useSupabaseSession();
const user = useSupabaseUser();
const { setLocale } = useI18n();

console.log(session, 'session');
console.log(user, 'user');
</script>
