// TODO: need revision

export interface AnimalFormData {
    eventType: 'lost' | 'found';
    animal_type: string;
    breed_id: string;
    name: string;
    gender: string;
    color: string;
    age: number | null;
    size: string;
    event_date: string;
    region_id: string;
    district_id: string;
    city: string;
    street: string;
    zip: string;
    full_name: string;
    email: string;
    phone: string;
}
