<template>
    <div class="layout-wrapper">
        <MainNavigation />
        <main>
            <div class="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
                <slot />
            </div>
        </main>
        <footer class="bg-tussock-800 border-t border-tussock-700">
            <div class="max-w-7xl mx-auto py-4 px-4 sm:px-6 lg:px-8 text-center text-sm text-tussock-200">Pet Finder ©{{ new Date().getFullYear() }} Created by Your Team</div>
        </footer>
    </div>
</template>

<script setup></script>

<style scoped>
.layout-wrapper {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    background-color: #f9f6ed; /* tussock-50 */
}

header {
    height: var(--header-height);
    flex-shrink: 0;
}

main {
    flex: 1 0 auto;
    min-height: calc(100vh - var(--header-height) - var(--footer-height, 0px));
}

footer {
    flex-shrink: 0;
}
</style>
