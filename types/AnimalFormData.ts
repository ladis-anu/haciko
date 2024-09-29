// TODO: need revision

export interface AnimalFormData {
    eventType: 'lost' | 'found';
    animalType: string;
    breed: string;
    name: string;
    gender: string;
    color: string;
    age: number | null;
    size: string;
    date: string;
    region: string;
    district: string;
    city: string;
    street: string;
    zip: string;
    fullName: string;
    email: string;
    phone: string;
}
