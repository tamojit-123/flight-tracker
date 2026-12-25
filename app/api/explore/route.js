import { rateLimiter, getClientIp } from '@/lib/rateLimiter';
import { adsbResponseToStates } from '@/lib/flightParser';

// Simple in-memory cache to reduce API calls
let cachedData = null;
let cacheTime = 0;
const CACHE_DURATION = 30000; // 30 seconds

async function fetchAllFlights() {
  // Check cache first
  if (cachedData && Date.now() - cacheTime < CACHE_DURATION) {
    return cachedData;
  }

  // Try OpenSky first (short timeout so serverless fallback stays well under 10s)
  try {
    console.log('Fetching from OpenSky Network...');
    const res = await fetch('https://opensky-network.org/api/states/all', {
      signal: AbortSignal.timeout(4000),
      headers: {
        'User-Agent': 'AeroTrack/1.0 (open-source flight tracker)',
        'Accept-Encoding': 'gzip',
      },
      cache: 'no-store',
    });

    if (res.ok) {
      const data = await res.json();
      if (data.states && data.states.length > 0) {
        cachedData = data;
        cacheTime = Date.now();
        return data;
      }
    } else if (res.status === 429) {
      console.warn('OpenSky rate limited, trying fallback...');
    } else {
      console.warn(`OpenSky returned ${res.status}`);
    }
  } catch (err) {
    console.warn('OpenSky failed:', err.message);
  }

  // Fallback: ADS-B.lol v2 regional queries (/dist/250 is the max supported radius), then opendata.adsb.fi
  const regions = [
    { lat: 40, lon: -74, dist: 250 },   // US East
    { lat: 34, lon: -118, dist: 250 },  // US West
    { lat: 51, lon: 0, dist: 250 },     // UK / Western Europe
    { lat: 48, lon: 11, dist: 250 },    // Central Europe
    { lat: 25, lon: 55, dist: 250 },    // Middle East
    { lat: 19, lon: 73, dist: 250 },    // India
    { lat: 1, lon: 104, dist: 250 },    // Southeast Asia
    { lat: 35, lon: 139, dist: 250 },   // East Asia
    { lat: -33, lon: 151, dist: 250 },  // Australia
  ];

  const providers = [
    (r) => `https://api.adsb.lol/v2/lat/${r.lat}/lon/${r.lon}/dist/${r.dist}`,
    (r) => `https://opendata.adsb.fi/api/v2/lat/${r.lat}/lon/${r.lon}/dist/${r.dist}`,
  ];

  for (const buildUrl of providers) {
    try {
      const results = await Promise.allSettled(
        regions.map(async (region) => {
          const res = await fetch(buildUrl(region), {
            signal: AbortSignal.timeout(4000),
            headers: { 'User-Agent': 'AeroTrack/1.0 (open-source flight tracker)' },
            cache: 'no-store',
          });
          if (!res.ok) throw new Error(`Upstream returned ${res.status}`);
          return res.json();
        })
      );

      const byHex = new Map();
      for (const outcome of results) {
        if (outcome.status !== 'fulfilled') continue;
        const rawList = outcome.value?.ac ?? outcome.value?.aircraft;
        const list = Array.isArray(rawList) ? rawList : [];
        for (const ac of list) {
          const key = (ac.hex || ac.icao || '').toLowerCase();
          if (key && !byHex.has(key)) byHex.set(key, ac);
        }
      }

      if (byHex.size > 0) {
        const states = adsbResponseToStates({ ac: [...byHex.values()] });
        const result = { states, time: Math.floor(Date.now() / 1000) };
        cachedData = result;
        cacheTime = Date.now();
        return result;
      }
    } catch (err) {
      console.warn('Regional fallback failed:', err.message);
    }
  }

  // If we have any cached data, return it even if stale
  if (cachedData) {
    console.warn('Returning stale cache');
    return cachedData;
  }

  throw new Error('All flight data sources exhausted');
}

export async function GET(req) {
  const ip = getClientIp(req);
  if (!rateLimiter.check(ip)) {
    return Response.json({ error: 'Rate limited', states: [] }, { status: 429 });
  }

  try {
    const data = await fetchAllFlights();
    return Response.json(data, {
      headers: {
        'Cache-Control': 'public, max-age=30, s-maxage=60',
      },
    });
  } catch (err) {
    console.error('Explore API error:', err.message);
    
    // Return cached data if available, even if error
    if (cachedData) {
      console.log('Returning cached data due to error');
      return Response.json(cachedData, {
        headers: {
          'Cache-Control': 'public, max-age=5',
          'X-From-Cache': 'true',
        },
        status: 200,
      });
    }

    // Return empty but valid response instead of 503
    // This prevents client-side errors while APIs recover
    console.warn('Returning empty data - all APIs unavailable');
    return Response.json({ 
      states: [],
      time: Math.floor(Date.now() / 1000),
      error: 'Flight data sources temporarily overloaded - try again in 1-2 minutes',
    }, { 
      status: 200,
      headers: {
        'Cache-Control': 'public, max-age=10',
        'X-Status': 'degraded',
      },
    });
  }
}