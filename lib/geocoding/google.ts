const GOOGLE_GEOCODE_ENDPOINT = 'https://maps.googleapis.com/maps/api/geocode/json';

interface GoogleGeocodeResult {
  formatted_address: string;
  geometry?: {
    location?: {
      lat?: number;
      lng?: number;
    };
  };
}

interface GoogleGeocodeResponse {
  results?: Array<GoogleGeocodeResult>;
  status?: string;
  error_message?: string;
}

export interface GeocodedLocation {
  formattedAddress: string;
  lat: number;
  lng: number;
}

interface GeocodeAddressInput {
  city: string | null;
  country?: string;
  street: string | null;
  zip: string | null;
}

function buildAddressLine(input: GeocodeAddressInput): string {
  const parts = [input.street, input.city, input.zip, input.country ?? 'Czechia']
    .map((part) => (part ?? '').trim())
    .filter((part) => part.length > 0);
  return parts.join(', ');
}

export async function geocodeAddress(input: GeocodeAddressInput): Promise<GeocodedLocation> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY ?? '';
  if (!apiKey) {
    throw new Error('Google geocoding is not configured (GOOGLE_MAPS_API_KEY missing).');
  }

  const addressLine = buildAddressLine(input);
  if (!addressLine) {
    throw new Error('Cannot geocode listing without address information.');
  }

  const url = new URL(GOOGLE_GEOCODE_ENDPOINT);
  url.searchParams.set('address', addressLine);
  url.searchParams.set('key', apiKey);

  const response = await fetch(url, {
    headers: { accept: 'application/json' },
    method: 'GET',
  });

  if (!response.ok) {
    throw new Error(`Google geocoding HTTP ${response.status}`);
  }

  const json = (await response.json()) as GoogleGeocodeResponse;
  if (json.status !== 'OK') {
    const message = json.error_message ? ` (${json.error_message})` : '';
    throw new Error(`Google geocoding failed with status ${json.status ?? 'UNKNOWN'}${message}`);
  }

  const first = json.results?.[0] ?? null;
  const lat = first?.geometry?.location?.lat;
  const lng = first?.geometry?.location?.lng;

  if (typeof lat !== 'number' || typeof lng !== 'number') {
    throw new Error('Google geocoding did not return coordinates.');
  }

  return {
    formattedAddress: first?.formatted_address ?? addressLine,
    lat,
    lng,
  };
}
