import type { AnimalFormData } from '#shared/types/AnimalFormData';

export const FORM_FIELD_LABELS: Record<keyof AnimalFormData, string> = {
    event_type: 'Event Type',
    animal_type: 'Animal Type',
    breed_id: 'Breed',
    name: "Name",
    gender: 'Gender',
    color: 'Color',
    age: 'Age',
    size: 'Size',
    event_date: 'Event Date',
    region_id: 'Region',
    district_id: 'District',
    city: 'City',
    street: 'Street and House Number',
    zip: 'ZIP',
    full_name: 'Full Name',
    email: 'Email',
    phone: 'Phone',
    photo_file: 'Photo',
};
