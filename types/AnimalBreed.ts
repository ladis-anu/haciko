import type { AnimalType } from './AnimalType';

export interface AnimalBreed {
    id: number;
    name: string;
    animal_type: AnimalType;
}
