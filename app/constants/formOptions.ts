import type { AnimalGender, AnimalSize, AnimalTypeFormField, EventType } from '#shared/types';

export const EVENT_TYPES: EventType[] = [
    { name: 'Lost', value: 'lost' },
    { name: 'Found', value: 'found' },
];

export const ANIMAL_TYPES: AnimalTypeFormField[] = [
    { name: 'Dog', value: 'dog', icon: '/path/to/dog-icon.svg' },
    { name: 'Cat', value: 'cat', icon: '/path/to/cat-icon.svg' },
    { name: 'Bird', value: 'bird', icon: '/path/to/bird-icon.svg' },
    { name: 'Other', value: 'other', icon: '/path/to/other-icon.svg' },
];

export const GENDERS: AnimalGender[] = [
    { name: 'Male', value: 'male' },
    { name: 'Female', value: 'female' },
    { name: 'Unknown', value: 'unknown' },
];

export const SIZES: AnimalSize[] = [
    { name: 'Tiny', value: 'tiny' },
    { name: 'Small', value: 'small' },
    { name: 'Medium', value: 'medium' },
    { name: 'Large', value: 'large' },
];
