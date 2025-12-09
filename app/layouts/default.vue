<template>
    <div class="flex flex-col min-h-screen bg-background">
        <MainNavigation />
        <main class="flex-1">
            <div class="container py-6">
                <slot />
            </div>
        </main>
        <footer class="bg-secondary border-t">
            <div class="container py-4 text-center text-sm text-muted-foreground">Pet Finder ©{{ new Date().getFullYear() }} Created by Your Team</div>
        </footer>
    </div>
</template>

<script setup></script>
