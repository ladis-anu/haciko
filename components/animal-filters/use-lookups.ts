'use client';

import { useEffect, useState } from 'react';

import type { AnimalBreed, District, Region } from '#shared/types';

export interface AnimalLookupsState {
  regions: Region[];
  districts: District[];
  breeds: AnimalBreed[];
  isLoading: boolean;
  error: string | null;
}

export function useAnimalLookups(): AnimalLookupsState {
  const [state, setState] = useState<AnimalLookupsState>({
    breeds: [],
    districts: [],
    error: null,
    isLoading: true,
    regions: [],
  });

  useEffect(() => {
    let cancelled = false;

    async function loadLookups() {
      setState((s) => ({ ...s, error: null, isLoading: true }));
      try {
        const [regionsRes, districtsRes, breedsRes] = await Promise.all([
          fetch('/api/region'),
          fetch('/api/district'),
          fetch('/api/breed'),
        ]);

        if (!regionsRes.ok || !districtsRes.ok || !breedsRes.ok) {
          throw new Error('Failed to load lookups');
        }

        const [regionsJson, districtsJson, breedsJson] = (await Promise.all([
          regionsRes.json(),
          districtsRes.json(),
          breedsRes.json(),
        ])) as [Array<Region>, Array<District>, Array<AnimalBreed>];

        if (cancelled) {
          return;
        }
        setState({
          breeds: breedsJson,
          districts: districtsJson,
          error: null,
          isLoading: false,
          regions: regionsJson,
        });
      } catch (error) {
        console.error('Error loading lookups:', error);
        if (cancelled) {
          return;
        }
        setState((s) => ({
          ...s,
          error: 'LOOKUPS_LOAD_FAILED',
          isLoading: false,
        }));
      }
    }

    void loadLookups();
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
