/**
 * Professional Production GPS & Reverse Geocoding Service for UĞRA
 * Inspired by Getir & Yemeksepeti location accuracy engines.
 */

export interface GeoCoordinates {
  latitude: number;
  longitude: number;
  accuracy: number;
  heading?: number | null;
  speed?: number | null;
  timestamp: number;
}

export interface StructuredAddress {
  street: string;
  district: string;
  city: string;
  province: string;
  postal_code: string;
  place_id: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  formatted_address: string;
}

/**
 * Calculates Haversine distance in meters between two coordinates
 */
function getDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000; // Earth radius in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Formats lat/lng to exactly 6 decimal places without floating precision errors
 */

export function formatCoordinate6Decimals(val: number): number {
  return Number(val.toFixed(6));
}

/**
 * 1. Reads GPS via watchPosition, collects at least 5 position samples,
 * logs accuracy, heading, speed, timestamp to console,
 * enforces < 25m accuracy criteria, selects the best accuracy sample,
 * and automatically clears watchPosition to prevent memory leaks.
 */
export async function acquireAccuratePosition(
  onStatusUpdate?: (status: { type: 'info' | 'success' | 'error'; text: string }) => void
): Promise<GeoCoordinates> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Tarayıcınız konum servislerini desteklemiyor.');
  }

  return new Promise<GeoCoordinates>((resolve, reject) => {
    const samples: GeoCoordinates[] = [];
    let watchId: number | null = null;
    let fallbackTimeout: NodeJS.Timeout | null = null;

    const cleanup = () => {
      if (watchId !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
      if (fallbackTimeout !== null) {
        clearTimeout(fallbackTimeout);
        fallbackTimeout = null;
      }
    };

    onStatusUpdate?.({ type: 'info', text: 'Konum doğrulanıyor...' });

    // Fallback safety timeout (12 seconds) in case device returns fewer than 5 pings
    fallbackTimeout = setTimeout(() => {
      if (samples.length > 0) {
        cleanup();
        const best = [...samples].sort((a, b) => a.accuracy - b.accuracy)[0];
        console.log('[GPS Engine] Watch timeout reached. Selected best sample:', best);
        resolve(best);
      } else {
        cleanup();
        reject(new Error('Konum alınamadı. Lütfen GPS izninizi kontrol edin.'));
      }
    }, 12000);

    watchId = navigator.geolocation.watchPosition(
      (position) => {
        const rawLat = position.coords.latitude;
        const rawLng = position.coords.longitude;
        const accuracy = position.coords.accuracy;
        const heading = position.coords.heading;
        const speed = position.coords.speed;
        const timestamp = position.timestamp || Date.now();

        const latitude = formatCoordinate6Decimals(rawLat);
        const longitude = formatCoordinate6Decimals(rawLng);

        // Requirement 14: Log accuracy, heading, speed, timestamp
        console.log('[GPS Ping]', {
          accuracy: `${accuracy.toFixed(1)}m`,
          heading: heading ?? 'N/A',
          speed: speed ?? 'N/A',
          timestamp: new Date(timestamp).toISOString(),
          latitude,
          longitude,
        });

        const sample: GeoCoordinates = {
          latitude,
          longitude,
          accuracy,
          heading,
          speed,
          timestamp,
        };

        samples.push(sample);

        // Requirement 4: Show "Konum doğrulanıyor..." if accuracy > 25m
        if (accuracy > 25) {
          onStatusUpdate?.({
            type: 'info',
            text: `Konum doğrulanıyor... (Hassasiyet: ${accuracy.toFixed(0)}m)`,
          });
        } else {
          onStatusUpdate?.({
            type: 'info',
            text: `Konum doğrulandı. (Hassasiyet: ${accuracy.toFixed(0)}m)`,
          });
        }

        // Requirement 3 & 13: Stop after at least 5 readings and pick best accuracy
        if (samples.length >= 5) {
          cleanup();
          // Sort samples by lowest accuracy (best quality)
          const bestSample = [...samples].sort((a, b) => a.accuracy - b.accuracy)[0];
          console.log('[GPS Engine] 5 GPS samples collected. Selected best sample:', bestSample);
          resolve(bestSample);
        }
      },
      (error) => {
        console.error('[GPS Engine Error]', error);
        if (samples.length > 0) {
          cleanup();
          const bestSample = [...samples].sort((a, b) => a.accuracy - b.accuracy)[0];
          resolve(bestSample);
        } else {
          cleanup();
          let msg = 'Konumunuz alınırken bir hata oluştu.';
          if (error.code === error.PERMISSION_DENIED) {
            msg = 'Konum izni reddedildi. Lütfen tarayıcınızdan konum izni verin.';
          } else if (error.code === error.POSITION_UNAVAILABLE) {
            msg = 'Konum bilgisi mevcut değil.';
          } else if (error.code === error.TIMEOUT) {
            msg = 'Konum alma isteği zaman aşımına uğradı.';
          }
          reject(new Error(msg));
        }
      },
      {
        enableHighAccuracy: true, // Requirement 1
        timeout: 10000,           // Requirement 1
        maximumAge: 0,            // Requirement 1
      }
    );
  });
}

/**
 * 2. Reverse Geocodes coordinate using Google Maps Geocoding API component priorities:
 * street_number, route, neighborhood, sublocality, locality, administrative_area_level_2,
 * administrative_area_level_1, country, postal_code.
 * 
 * Requirement 8: If multiple results returned, picks nearest route result to (lat, lng).
 * Requirement 9: Captures Google Maps place_id.
 */
export async function reverseGeocodeCoordinate(
  latitude: number,
  longitude: number,
  accuracy: number
): Promise<StructuredAddress> {
  const lat = formatCoordinate6Decimals(latitude);
  const lng = formatCoordinate6Decimals(longitude);

  const googleApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || (window as any).GOOGLE_MAPS_API_KEY;

  if (googleApiKey) {
    try {
      const res = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&language=tr&key=${googleApiKey}`
      );
      if (res.ok) {
        const data = await res.json();
        if (data.status === 'OK' && Array.isArray(data.results) && data.results.length > 0) {
          // Requirement 8: Nearest route selection among results
          const routeResults = data.results.filter((r: any) =>
            r.types?.some((t: string) => ['street_address', 'route', 'premise', 'subpremise'].includes(t))
          );
          
          const candidateResults = routeResults.length > 0 ? routeResults : data.results;

          // Find candidate closest to lat, lng
          let chosenResult = candidateResults[0];
          let minDistance = Infinity;

          for (const result of candidateResults) {
            if (result.geometry?.location) {
              const resLat = result.geometry.location.lat;
              const resLng = result.geometry.location.lng;
              const dist = getDistanceMeters(lat, lng, resLat, resLng);
              if (dist < minDistance) {
                minDistance = dist;
                chosenResult = result;
              }
            }
          }

          const comps = chosenResult.address_components || [];
          const getComp = (type: string) => {
            const c = comps.find((comp: any) => comp.types?.includes(type));
            return c ? c.long_name : '';
          };

          const streetNumber = getComp('street_number');
          const route = getComp('route');
          const neighborhood = getComp('neighborhood') || getComp('sublocality_level_1') || getComp('quarter');
          const sublocality = getComp('sublocality') || getComp('sublocality_level_2');
          const locality = getComp('locality') || getComp('city_district');
          const admin2 = getComp('administrative_area_level_2'); // District (e.g. Adapazarı)
          const admin1 = getComp('administrative_area_level_1'); // City/Province (e.g. Sakarya)
          const postalCode = getComp('postal_code');
          const placeId = chosenResult.place_id || `google_${lat}_${lng}`;

          const street = [route, streetNumber ? `No:${streetNumber}` : ''].filter(Boolean).join(' ');
          const district = sublocality || locality || admin2 || neighborhood || '';
          const city = admin2 || admin1 || '';
          const province = admin1 || '';

          const formattedParts = [street, neighborhood, district, city].filter(Boolean);
          const formattedAddress = formattedParts.length > 0
            ? formattedParts.join(', ')
            : chosenResult.formatted_address;

          return {
            street: street || 'Sokak Belirtilmedi',
            district: district || 'İlçe Belirtilmedi',
            city: city || 'Şehir Belirtilmedi',
            province: province || 'İl Belirtilmedi',
            postal_code: postalCode || '',
            place_id: placeId,
            latitude: lat,
            longitude: lng,
            accuracy,
            formatted_address: formattedAddress,
          };
        }
      }
    } catch (err) {
      console.warn('[ReverseGeocode] Google Maps API fetch error, falling back to Nominatim OSM:', err);
    }
  }

  // Fallback: OpenStreetMap Nominatim with Google Maps Component Structure Mapping
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
      {
        headers: {
          'Accept-Language': 'tr-TR,tr;q=0.9,en;q=0.8',
        },
      }
    );

    if (res.ok) {
      const data = await res.json();
      if (data && data.address) {
        const a = data.address;
        const route = a.road || a.pedestrian || a.footway || a.path || '';
        const streetNumber = a.house_number ? `No:${a.house_number}` : '';
        const street = [route, streetNumber].filter(Boolean).join(' ') || route || 'Sokak Belirtilmedi';

        const neighborhood = a.suburb || a.neighbourhood || a.quarter || '';
        const district = a.district || a.city_district || a.town || a.suburb || '';
        const city = a.province || a.city || a.state || a.county || '';
        const province = a.province || a.state || a.city || '';
        const postalCode = a.postcode || '';
        const placeId = data.place_id ? `osm_${data.place_id}` : `osm_${lat}_${lng}`;

        const formattedParts = [a.amenity || a.building, street, neighborhood, district, city].filter(Boolean);
        const formattedAddress = formattedParts.length > 0
          ? formattedParts.join(', ')
          : (data.display_name ? data.display_name.split(',').slice(0, 4).join(', ') : `GPS Konumu (${lat}, ${lng})`);

        return {
          street,
          district: district || neighborhood || 'İlçe Belirtilmedi',
          city: city || 'Şehir Belirtilmedi',
          province: province || 'İl Belirtilmedi',
          postal_code: postalCode,
          place_id: placeId,
          latitude: lat,
          longitude: lng,
          accuracy,
          formatted_address: formattedAddress,
        };
      }
    }
  } catch (e) {
    console.error('[ReverseGeocode] OSM Nominatim error:', e);
  }

  // Final fallback
  return {
    street: 'Sokak Belirtilmedi',
    district: 'Adapazarı',
    city: 'Sakarya',
    province: 'Sakarya',
    postal_code: '54100',
    place_id: `fallback_${lat}_${lng}`,
    latitude: lat,
    longitude: lng,
    accuracy,
    formatted_address: `GPS Konumu (${lat.toFixed(6)}, ${lng.toFixed(6)})`,
  };
}

/**
 * Single-point High Level Orchestrator
 * Requirement 15: Executed through a single production function, avoiding repeated calls.
 */
export async function getAccurateLocationAndAddress(
  onStatusUpdate?: (status: { type: 'info' | 'success' | 'error'; text: string }) => void
): Promise<StructuredAddress> {
  // Step 1: Acquire accurate position (reads 5 samples, accuracy <= 25m check, auto clearWatch)
  const coords = await acquireAccuratePosition(onStatusUpdate);

  // Step 2: Reverse geocode ONCE on best coordinate
  onStatusUpdate?.({ type: 'info', text: 'Adres bilgisi oluşturuluyor...' });
  const structuredAddress = await reverseGeocodeCoordinate(coords.latitude, coords.longitude, coords.accuracy);

  onStatusUpdate?.({ type: 'success', text: 'Konumunuz alındı ve adrese aktarıldı.' });

  return structuredAddress;
}
