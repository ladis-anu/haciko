class FileUtils {
    static getPhotoUrl(file: File | null): string {
        return file ? URL.createObjectURL(file) : '';
    }
}

export default defineNuxtPlugin(nuxtApp => {
    return {
        provide: {
            fileUtils: FileUtils,
        },
    };
});
