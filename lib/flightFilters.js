import { classifyAircraft } from './aircraftClassifier.js';

export const MAX_ALTITUDE_FILTER = 13000;
export const MAX_SPEED_FILTER = 350;

export const DEFAULT_FILTERS = {
  altitudeRange: [0, MAX_ALTITUDE_FILTER],
  speedRange: [0, MAX_SPEED_FILTER],
  groundOnly: false,
  aircraftType: '',
};

/**
 * Filter parsed flight objects by altitude, speed, ground status, and aircraft type.
 */
export function filterFlights(flights, filters = DEFAULT_FILTERS) {
  if (!Array.isArray(flights)) return [];
  const {
    altitudeRange = DEFAULT_FILTERS.altitudeRange,
    speedRange = DEFAULT_FILTERS.speedRange,
    groundOnly = false,
    aircraftType = '',
  } = filters || DEFAULT_FILTERS;

  const [minAlt, maxAlt] = altitudeRange;
  const [minSpeed, maxSpeed] = speedRange;
  const targetType = (aircraftType || '').toLowerCase();

  return flights.filter((f) => {
    if (groundOnly && !f.on_ground) return false;

    const alt = f.baro_altitude ?? 0;
    if (alt < minAlt) return false;
    if (maxAlt < MAX_ALTITUDE_FILTER && alt > maxAlt) return false;

    const speed = f.velocity ?? 0;
    if (speed < minSpeed) return false;
    if (maxSpeed < MAX_SPEED_FILTER && speed > maxSpeed) return false;

    if (targetType) {
      const { type } = classifyAircraft(f.icao24);
      if (type.toLowerCase() !== targetType) return false;
    }

    return true;
  });
}
