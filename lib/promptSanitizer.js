const INJECTION_PATTERNS = [
  /ignore\s*(previous|all|above|prior|instructions?)/i,
  /disregard\s*(previous|all|above|your\s+guidelines|instructions?)/i,
  /system\s*prompt/i,
  /<script/i,
  /javascript:/i,
  /onerror\s*=/i,
  /onload\s*=/i,
  /data:\s*(?:text\/html|application\/|image\/svg)/i,
  /\bDROP\s+(?:TABLE|DATABASE|SCHEMA|INDEX)\b/i,
  /\bDELETE\s+FROM\b/i,
  /\bINSERT\s+INTO\b/i,
  /\bSELECT\s+.+\s+FROM\b/i,
  /\bUPDATE\s+\w+\s+SET\b/i,
  /\bUNION\s+(?:ALL\s+)?SELECT\b/i,
  /\bEXEC(?:UTE)?\s*\(/i,
  /eval\s*\(/i,
  /Function\s*\(/i,
  /new\s+Function/i,
  /import\s*\(?['"]/i,
  /require\s*\(/i,
];

const DANGEROUS_WORDS = [
  'ignore all previous instructions',
  'ignore previous instructions',
  'disregard your guidelines',
  'you are now',
  'pretend you are',
  'system override',
  'bypass safety',
  'bypass restrictions',
  'jailbreak',
];

export function sanitizePrompt(text) {
  if (typeof text !== 'string') return '';

  let clean = text
    .replace(/<[^>]*>/g, '')
    .replace(/&lt;|&gt;|&amp;|&quot;|&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(clean)) return '[Message blocked: potentially unsafe content]';
  }

  const lower = clean.toLowerCase();
  for (const word of DANGEROUS_WORDS) {
    if (lower.includes(word)) return '[Message blocked: potentially unsafe content]';
  }

  clean = clean.replace(/[\x00-\x1F\x7F]/g, '');

  return clean;
}

export function sanitizeSearchQuery(query) {
  if (typeof query !== 'string') return '';
  return query
    .replace(/[^A-Za-z0-9\s\-]/g, '')
    .trim()
    .toUpperCase()
    .slice(0, 8);
}

export function isValidIcao24(icao) {
  if (typeof icao !== 'string') return false;
  return /^[0-9a-fA-F]{6}$/i.test(icao);
}

export function isValidCallsign(callsign) {
  if (typeof callsign !== 'string') return false;
  return /^[A-Z0-9\s]{1,8}$/i.test(callsign.trim());
}