<template>
    <div class="pointer-events-none fixed right-4 top-4 z-50 flex w-full max-w-sm flex-col gap-3">
        <TransitionGroup name="toast">
            <div
                v-for="toast in toasts"
                :key="toast.id"
                class="pointer-events-auto rounded-lg border px-4 py-3 text-sm shadow-lg"
                :class="toastClass(toast.variant)">
                <p class="font-semibold">{{ toast.title }}</p>
                <p v-if="toast.description" class="mt-1 text-xs text-amber-800">{{ toast.description }}</p>
            </div>
        </TransitionGroup>
    </div>
</template>

<script setup lang="ts">
import type { ToastVariant } from '@/composables/useToast';

const { toasts } = useToast();

const toastClass = (variant?: ToastVariant) => {
    if (variant === 'success') return 'border-emerald-200 bg-emerald-50 text-emerald-900';
    if (variant === 'error') return 'border-rose-200 bg-rose-50 text-rose-900';
    return 'border-amber-200 bg-amber-50 text-amber-900';
};
</script>

<style scoped>
.toast-enter-active,
.toast-leave-active {
    transition: all 0.2s ease;
}

.toast-enter-from,
.toast-leave-to {
    opacity: 0;
    transform: translateY(-6px);
}
</style>
