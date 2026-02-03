export type ToastVariant = 'default' | 'success' | 'error';

export interface ToastItem {
    id: number;
    title: string;
    description?: string;
    variant?: ToastVariant;
    duration?: number;
}

export const useToast = () => {
    const toasts = useState<Array<ToastItem>>('toasts', () => []);

    const removeToast = (id: number) => {
        toasts.value = toasts.value.filter((toast) => toast.id !== id);
    };

    const showToast = (toast: Omit<ToastItem, 'id'>) => {
        const id = Date.now() + Math.floor(Math.random() * 1000);
        const duration = toast.duration ?? 3000;
        const variant = toast.variant ?? 'default';

        toasts.value = [...toasts.value, { ...toast, id, variant }];

        if (import.meta.client) {
            setTimeout(() => {
                removeToast(id);
            }, duration);
        }
    };

    return {
        toasts,
        showToast,
        removeToast,
    };
};
