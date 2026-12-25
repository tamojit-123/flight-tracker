'use client';
import { useEffect, useRef } from 'react';

function toGeoJSON(flights) {
  return {
    type: 'FeatureCollection',
    features: (flights || []).map(f => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [f.longitude, f.latitude],
      },
      properties: {
        icao24: f.icao24,
        callsign: f.callsign || '------',
        altitude: f.baro_altitude || 0,
        velocity: f.velocity || 0,
        heading: f.true_track || f.heading || 0,
        on_ground: f.on_ground || false,
        country: f.origin_country || 'Unknown',
        squawk: f.squawk || '0000',
        vert_rate: f.vertical_rate || 0,
        last_contact: f.last_contact || 0,
        color: f.on_ground ? '#FF3A5C' : f.baro_altitude > 10000 ? '#00D4FF' : f.baro_altitude > 5000 ? '#ffffff' : '#FFB800',
      },
    })),
  };
}

export function FlightLayer({ map, flights, onFlightClick }) {
  const layerAddedRef = useRef(false);
  const onFlightClickRef = useRef(onFlightClick);
  const flightsRef = useRef(flights);

  useEffect(() => {
    onFlightClickRef.current = onFlightClick;
  }, [onFlightClick]);

  useEffect(() => {
    flightsRef.current = flights;
  }, [flights]);

  // Setup source, layers, and event listeners once per map instance
  useEffect(() => {
    if (!map || !map.loaded()) return;

    const handleClick = (e) => {
      if (e.features && e.features[0]) {
        onFlightClickRef.current?.(e.features[0].properties);
      }
    };
    const handleMouseEnter = () => {
      map.getCanvas().style.cursor = 'pointer';
    };
    const handleMouseLeave = () => {
      map.getCanvas().style.cursor = '';
    };

    try {
      if (!map.getSource('flights')) {
        map.addSource('flights', {
          type: 'geojson',
          data: toGeoJSON(flightsRef.current),
        });

        map.addLayer({
          id: 'flight-points',
          type: 'circle',
          source: 'flights',
          paint: {
            'circle-radius': [
              'interpolate',
              ['linear'],
              ['zoom'],
              2, 2,
              6, 4,
              10, 8,
            ],
            'circle-color': ['get', 'color'],
            'circle-opacity': 0.9,
            'circle-stroke-width': 1,
            'circle-stroke-color': 'rgba(255,255,255,0.3)',
          },
        });

        map.addLayer({
          id: 'flight-labels',
          type: 'symbol',
          source: 'flights',
          minzoom: 6,
          layout: {
            'text-field': ['get', 'callsign'],
            'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
            'text-size': 10,
            'text-rotation-alignment': 'map',
            'text-allow-overlap': false,
          },
          paint: {
            'text-color': '#ffffff',
            'text-halo-color': 'rgba(0,0,0,0.8)',
            'text-halo-width': 1,
          },
        });

        map.on('click', 'flight-points', handleClick);
        map.on('mouseenter', 'flight-points', handleMouseEnter);
        map.on('mouseleave', 'flight-points', handleMouseLeave);
        layerAddedRef.current = true;
      }
    } catch (err) {
      console.warn('FlightLayer error:', err);
    }

    return () => {
      try {
        if (layerAddedRef.current && map && !map.isRemoved?.()) {
          map.off('click', 'flight-points', handleClick);
          map.off('mouseenter', 'flight-points', handleMouseEnter);
          map.off('mouseleave', 'flight-points', handleMouseLeave);
          if (map.getLayer('flight-labels')) map.removeLayer('flight-labels');
          if (map.getLayer('flight-points')) map.removeLayer('flight-points');
          if (map.getSource('flights')) map.removeSource('flights');
          layerAddedRef.current = false;
        }
      } catch (err) {
        // Map may have been removed, ignore cleanup errors
      }
    };
  }, [map]);

  // Update GeoJSON data in-place on each poll/filter update without tearing down layers
  useEffect(() => {
    if (!map || !flights) return;
    try {
      const source = map.getSource('flights');
      if (source) {
        source.setData(toGeoJSON(flights));
      }
    } catch (err) {
      console.warn('FlightLayer update error:', err);
    }
  }, [map, flights]);

  return null;
}