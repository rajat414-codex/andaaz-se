/**
 * Lightweight IndexedDB persistence for user-recorded / uploaded voice clips
 * and cached Cloud Neural TTS blobs (`src/utils/voiceStorage.js`).
 */

const DB_NAME = 'andaaz_voice_studio_v1';
const STORE_NAME = 'clips';
const DB_VERSION = 1;

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export async function saveVoiceClip(key, blob, meta = {}) {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(
        {
          blob,
          mimeType: blob.type || meta.mimeType || 'audio/webm',
          fileName: meta.fileName || `${key}.webm`,
          source: meta.source || 'user_recording',
          updatedAt: Date.now(),
        },
        key
      );
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function getVoiceClip(key) {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function deleteVoiceClip(key) {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function listSavedVoiceMeta() {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const keysReq = store.getAllKeys();
      keysReq.onsuccess = () => {
        const keys = keysReq.result || [];
        const out = {};
        if (!keys.length) {
          resolve(out);
          return;
        }
        let pending = keys.length;
        keys.forEach((k) => {
          const g = store.get(k);
          g.onsuccess = () => {
            if (g.result) {
              out[String(k)] = {
                source: g.result.source || 'user_recording',
                fileName: g.result.fileName || '',
                mimeType: g.result.mimeType || 'audio/webm',
                updatedAt: g.result.updatedAt || Date.now(),
              };
            }
            if (--pending === 0) resolve(out);
          };
          g.onerror = () => {
            if (--pending === 0) resolve(out);
          };
        });
      };
      keysReq.onerror = () => resolve({});
    });
  } catch {
    return {};
  }
}

/**
 * Generates a drop-in manifest JSON showing exact `public/audio/<dishId>/scene-<index>.mp3`
 * paths so recorded clips can be dropped straight into the repository for live demos.
 */
export function buildAudioManifest(recipe, savedMeta = {}) {
  const scenes = [
    { index: 0, key: `${recipe.id}:welcome`, label: 'Intro Greeting' },
    { index: 1, key: `${recipe.id}:intro`, label: 'Scene 1 · Ingredients & Swaps' },
    ...recipe.steps.map((s, idx) => ({
      index: idx + 2,
      key: `${recipe.id}:${s.id}`,
      label: `Step ${s.stepNumber}: ${s.title}`,
    })),
    { index: recipe.steps.length + 2, key: `${recipe.id}:serve`, label: 'Final Serve' },
  ];

  return {
    dishId: recipe.id,
    dishName: recipe.name,
    generatedAt: new Date().toISOString(),
    instructions:
      'Place recorded .mp3 files at public/audio/<dishId>/scene-<index>.mp3 and redeploy so Tier 1 plays real studio voice automatically for every visitor.',
    scenes: scenes.map((sc) => ({
      index: sc.index,
      sceneKey: sc.key,
      label: sc.label,
      expectedPath: `public/audio/${recipe.id}/scene-${sc.index}.mp3`,
      savedLocally: Boolean(savedMeta[sc.key]),
      localSource: savedMeta[sc.key]?.source || null,
    })),
  };
}
