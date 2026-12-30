import type { ResolvedLocation } from '@atmos/shared';
import { env } from '../config/env.js';
import { fetchJsonWithRetry, type GeocodingProvider } from './interfaces.js';

interface NominatimReverseResponse {
  name?: string;
  display_name?: string;
  address?: {
    suburb?: string;
    neighbourhood?: string;
    city_district?: string;
    city?: string;
    town?: string;
    village?: string;
    county?: string;
    state?: string;
    country?: string;
    country_code?: string;
  };
}

interface NominatimSearchItem {
  display_name: string;
  name?: string;
  lat: string;
  lon: string;
  address?: NominatimReverseResponse['address'];
}

export class NominatimProvider implements GeocodingProvider {
  readonly name = 'OpenStreetMap Nominatim';

  async searchLocations(query: string, limit = 6): Promise<ResolvedLocation[]> {
    const params = new URLSearchParams({
      q: query,
      format: 'jsonv2',
      addressdetails: '1',
      limit: String(limit)
    });

    const data = await fetchJsonWithRetry<NominatimSearchItem[]>(
      `https://nominatim.openstreetmap.org/search?${params.toString()}`,
      {
        headers: {
          'User-Agent': env.GEOCODING_USER_AGENT,
          'Accept-Language': 'en'
        }
      },
      { provider: this.name, retries: 1 }
    );

    return data.map((item) => {
      const addr = item.address ?? {};
      const city = addr.city || addr.town || addr.village || item.name || item.display_name.split(',')[0];
      return {
        name: city,
        locality: addr.suburb || addr.neighbourhood || addr.city_district,
        region: addr.state,
        country: addr.country,
        countryCode: addr.country_code?.toUpperCase(),
        lat: Number(item.lat),
        lon: Number(item.lon),
        provider: this.name
      };
    });
  }

  async reverseGeocode(lat: number, lon: number): Promise<ResolvedLocation> {
    const params = new URLSearchParams({
      lat: lat.toFixed(5),
      lon: lon.toFixed(5),
      format: 'jsonv2',
      addressdetails: '1'
    });

    const data = await fetchJsonWithRetry<NominatimReverseResponse>(
      `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
      {
        headers: {
          'User-Agent': env.GEOCODING_USER_AGENT,
          'Accept-Language': 'en'
        }
      },
      { provider: this.name, retries: 1 }
    );

    const addr = data.address ?? {};
    const locality = addr.suburb || addr.neighbourhood || addr.city_district;
    const city =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.county ||
      data.name ||
      locality ||
      `Area (${lat.toFixed(2)}, ${lon.toFixed(2)})`;

    return {
      name: locality && locality !== city ? `${locality}, ${city}` : city,
      locality,
      region: addr.state,
      country: addr.country,
      countryCode: addr.country_code?.toUpperCase(),
      lat,
      lon,
      provider: this.name
    };
  }
}
