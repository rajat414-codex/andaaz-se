import realMediaVault from '../data/realMediaVault.json';

/**
 * 3-Layer Real-Image Media Resolver (`src/services/mediaResolver.js`).
 * STRICT RULE: Zero AI-generated food images. Every resolved photo must come from a real
 * verified photograph with source & attribution, or explicitly return `pending_verification`.
 */

const CACHE_PREFIX = 'andaaz_real_media_v1:';
const memoryCache = new Map();

function readCached(key) {
  if (memoryCache.has(key)) return memoryCache.get(key);
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.url) {
        memoryCache.set(key, parsed);
        return parsed;
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

function writeCached(key, asset) {
  memoryCache.set(key, asset);
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(asset));
  } catch {
    // Ignore quota errors
  }
}

/**
 * Layer 2A: Pexels API (when VITE_PEXELS_API_KEY is configured)
 */
async function fetchFromPexels(query, apiKey) {
  if (!apiKey) return null;
  try {
    const res = await fetch(
      `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=1&orientation=landscape`,
      { headers: { Authorization: apiKey } }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const photo = json?.photos?.[0];
    if (!photo?.src?.medium) return null;
    return {
      url: photo.src.medium,
      source: 'Pexels',
      attribution: `Photo by ${photo.photographer || 'Pexels'}`,
      pageUrl: photo.url,
      status: 'live_fetched',
    };
  } catch {
    return null;
  }
}

/**
 * Layer 2B: Unsplash API (when VITE_UNSPLASH_ACCESS_KEY is configured)
 */
async function fetchFromUnsplash(query, accessKey) {
  if (!accessKey) return null;
  try {
    const res = await fetch(
      `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=1&orientation=landscape`,
      { headers: { Authorization: `Client-ID ${accessKey}` } }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const photo = json?.results?.[0];
    if (!photo?.urls?.regular) return null;
    return {
      url: photo.urls.regular,
      source: 'Unsplash',
      attribution: `Photo by ${photo.user?.name || 'Unsplash'}`,
      pageUrl: photo.links?.html,
      status: 'live_fetched',
    };
  } catch {
    return null;
  }
}

/**
 * Layer 2C: Public Wikipedia REST Summary thumbnail (real CC photos, zero API key required)
 */
async function fetchFromWikipedia(query) {
  const cleaned = String(query || '')
    .toLowerCase()
    .replace(/\b(fresh|grated|sliced|chopped|diced|finely|crispy|fried|roasted|boiled|indian|homemade|raw|dry|whole|bowl|plate|glass|cup|spoon|pan|kadhai|style|powder)\b/g, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const words = (cleaned || String(query || '').trim()).split(/\s+/).filter(Boolean);
  const candidates = [];
  if (words.length >= 2) {
    candidates.push(
      words.slice(0, 2).map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('_')
    );
  }
  if (words.length >= 1) {
    candidates.push(words[0].charAt(0).toUpperCase() + words[0].slice(1).toLowerCase());
  }

  for (const title of candidates) {
    try {
      const res = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`
      );
      if (!res.ok) continue;
      const json = await res.json();
      const src = json?.thumbnail?.source || '';
      if (!src || src.includes('.svg') || /Koeh-|Medizinal-Pflanzen|flag/i.test(src)) continue;
      return {
        url: src.replace(/\/\d+px-/, '/800px-'),
        source: 'Wikimedia Commons',
        attribution: `${json.titles?.normalized || title} · CC/Wikimedia`,
        pageUrl: json.content_urls?.desktop?.page,
        status: 'live_fetched',
      };
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * Synchronous Layer 1 lookup from curated vault (instant zero-flicker render).
 */
export function getVaultPhotoSync(imageKey, cloudFrontBaseUrl = '') {
  if (!imageKey) return null;
  if (cloudFrontBaseUrl && cloudFrontBaseUrl.trim()) {
    const base = cloudFrontBaseUrl.trim().replace(/\/+$/, '');
    return {
      url: `${base}/${imageKey}.jpg`,
      source: 'S3 + CloudFront Vault',
      attribution: 'Verified Real Photo · Andaaz Se Vault',
      status: 'verified_vault',
    };
  }
  const entry = realMediaVault[imageKey];
  if (entry && entry.url) return entry;
  return null;
}

/**
 * Full 3-Layer Real Media Resolver:
 * 1. Curated Real Vault (S3 + CloudFront or verified local vault JSON)
 * 2. Live Real-Photo Fetcher (Pexels -> Unsplash -> Wikimedia Commons) cached in localStorage
 * 3. Graceful Real Fallback (parent ingredient real photo OR "Real photo pending verification")
 */
export async function resolveRealMedia({
  imageKey,
  searchQuery,
  parentIngredientKey,
  config = {},
}) {
  // Layer 1: Curated Vault
  const vaultHit = getVaultPhotoSync(imageKey, config.cloudFrontMediaUrl);
  if (vaultHit && vaultHit.url && !config.cloudFrontMediaUrl) {
    return vaultHit;
  }

  // Layer 2: Cache check
  const cacheKey = `${imageKey || searchQuery}`.toLowerCase();
  const cached = readCached(cacheKey);
  if (cached) return cached;

  // Live Real-Photo Fetch (Pexels -> Unsplash -> Wikipedia/Wikimedia)
  const query = searchQuery || imageKey || '';
  if (query.trim()) {
    const pexels = await fetchFromPexels(query, config.pexelsApiKey);
    if (pexels) {
      writeCached(cacheKey, pexels);
      return pexels;
    }

    const unsplash = await fetchFromUnsplash(query, config.unsplashAccessKey);
    if (unsplash) {
      writeCached(cacheKey, unsplash);
      return unsplash;
    }

    const wiki = await fetchFromWikipedia(query);
    if (wiki) {
      writeCached(cacheKey, wiki);
      return wiki;
    }
  }

  // Layer 3A: Fallback to verified real photo of parent ingredient
  if (parentIngredientKey) {
    const parentHit = getVaultPhotoSync(parentIngredientKey, '');
    if (parentHit && parentHit.url) {
      return {
        ...parentHit,
        status: 'parent_fallback',
        attribution: `${parentHit.attribution} (parent ingredient ref)`,
      };
    }
  }

  // Layer 3B: Explicit honest typographic fallback (never fake/AI images!)
  return {
    url: null,
    source: 'Pending',
    attribution: 'Real photo pending verification',
    status: 'pending_verification',
  };
}
