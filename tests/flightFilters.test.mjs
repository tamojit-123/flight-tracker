import test from 'node:test';
import assert from 'node:assert/strict';
import { filterFlights, DEFAULT_FILTERS } from '../lib/flightFilters.js';

const sampleFlights = [
  { icao24: '3c4a01', callsign: 'DLH123', baro_altitude: 11000, velocity: 240, on_ground: false }, // Commercial (Boeing 777)
  { icao24: 'a01234', callsign: 'FDX456', baro_altitude: 9500, velocity: 220, on_ground: false },  // Cargo
  { icao24: 'e01234', callsign: 'RCH001', baro_altitude: 6000, velocity: 300, on_ground: false },  // Military
  { icao24: 'c01234', callsign: 'N123AB', baro_altitude: 0, velocity: 10, on_ground: true },      // Private on ground
  { icao24: '3c4b02', callsign: 'BAW999', baro_altitude: 13500, velocity: 260, on_ground: false }, // Commercial above 13000m
];

test('filterFlights returns all flights under DEFAULT_FILTERS including >13000m', () => {
  const result = filterFlights(sampleFlights, DEFAULT_FILTERS);
  assert.equal(result.length, 5);
});

test('filterFlights filters by altitudeRange', () => {
  const result = filterFlights(sampleFlights, {
    ...DEFAULT_FILTERS,
    altitudeRange: [8000, 12000],
  });
  assert.deepEqual(result.map(f => f.callsign), ['DLH123', 'FDX456']);
});

test('filterFlights filters by speedRange', () => {
  const result = filterFlights(sampleFlights, {
    ...DEFAULT_FILTERS,
    speedRange: [250, 350],
  });
  assert.deepEqual(result.map(f => f.callsign), ['RCH001', 'BAW999']);
});

test('filterFlights filters by groundOnly', () => {
  const result = filterFlights(sampleFlights, {
    ...DEFAULT_FILTERS,
    groundOnly: true,
  });
  assert.deepEqual(result.map(f => f.callsign), ['N123AB']);
});

test('filterFlights filters by aircraftType', () => {
  const result = filterFlights(sampleFlights, {
    ...DEFAULT_FILTERS,
    aircraftType: 'cargo',
  });
  assert.deepEqual(result.map(f => f.callsign), ['FDX456']);
});
