// TODO: need revision

export interface AnimalFormData {
    event_type: 'lost' | 'found';
    animal_type: string;
    breed_id?: number | null;
    name: string;
    gender: string;
    color: string;
    age?: number | null;
    size: string;
    event_date: string;
    region_id: number;
    district_id: number;
    city: string;
    street: string;
    zip: string;
    full_name: string;
    email: string;
    phone: string;
    photo_file: File | null;
}

export interface AnimalDetail extends AnimalFormData {
    status: string;
    id: number;
    last_seen: string;
    photo_url: string;
}
