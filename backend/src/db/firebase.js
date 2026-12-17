const { initializeApp, getApps, cert, applicationDefault } = require('firebase-admin');
const { getDatabase } = require('firebase-admin/database');
const fs = require('fs');
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const DEFAULT_DATABASE_URL = 'https://traco2-e777c-default-rtdb.asia-southeast1.firebasedatabase.app';

let _rtdb = null;
let _mockMode = false;

/**
 * Resolves Firebase service account credentials from environment or local key file.
 * Returns null if no explicit credentials are configured.
 */
function loadServiceAccount() {
  const inlineJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (inlineJson && inlineJson.trim()) {
    const raw = inlineJson.trim().startsWith('{')
      ? inlineJson.trim()
      : Buffer.from(inlineJson.trim(), 'base64').toString('utf8');
    return JSON.parse(raw);
  }

  const envPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  const candidatePaths = [
    envPath ? path.resolve(__dirname, '../../', envPath) : null,
    envPath ? path.resolve(envPath) : null,
    path.join(__dirname, '../../serviceAccountKey.json'),
  ].filter(Boolean);

  for (const p of candidatePaths) {
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    }
  }

  return null;
}

/**
 * Creates an in-memory RTDB-like store strictly for isolated automated tests
 * when no Firebase credentials or RTDB emulator are configured.
 */
function createInMemoryRtdb() {
  const store = {};

  function getAtPath(segments) {
    let curr = store;
    for (const seg of segments) {
      if (curr == null || typeof curr !== 'object') return undefined;
      curr = curr[seg];
    }
    return curr === undefined ? null : structuredClone(curr);
  }

  function setAtPath(segments, value) {
    if (segments.length === 0) return;
    let curr = store;
    for (let i = 0; i < segments.length - 1; i++) {
      const seg = segments[i];
      if (!curr[seg] || typeof curr[seg] !== 'object') {
        curr[seg] = {};
      }
      curr = curr[seg];
    }
    const leaf = segments[segments.length - 1];
    if (value === null || value === undefined) {
      delete curr[leaf];
    } else {
      curr[leaf] = structuredClone(value);
    }
  }

  function makeRef(refPath = '') {
    const clean = refPath.replace(/^\/+|\/+$/g, '');
    const segments = clean ? clean.split('/') : [];

    const api = {
      async once() {
        const val = getAtPath(segments);
        return {
          exists: () => val !== null && val !== undefined,
          val: () => (val === undefined ? null : val),
        };
      },
      async set(value) {
        setAtPath(segments, value);
      },
      async update(patch) {
        if (segments.length === 0) {
          for (const [k, v] of Object.entries(patch || {})) {
            setAtPath(k.replace(/^\/+|\/+$/g, '').split('/'), v);
          }
          return;
        }
        const existing = getAtPath(segments);
        const base = existing && typeof existing === 'object' ? existing : {};
        for (const [k, v] of Object.entries(patch || {})) {
          if (k.includes('/')) {
            setAtPath([...segments, ...k.split('/')], v);
          } else if (v === null || v === undefined) {
            delete base[k];
          } else {
            base[k] = structuredClone(v);
          }
        }
        setAtPath(segments, base);
      },
      async remove() {
        setAtPath(segments, null);
      },
      async transaction(updater) {
        const curr = getAtPath(segments);
        const next = updater(curr);
        if (next === undefined) return { committed: false, snapshot: { val: () => curr } };
        setAtPath(segments, next);
        return { committed: true, snapshot: { val: () => next } };
      },
      orderByChild(field) {
        return {
          equalTo(target) {
            const filterVal = (limit) => {
              const obj = getAtPath(segments) || {};
              const out = {};
              let count = 0;
              for (const [k, v] of Object.entries(obj)) {
                if (v && v[field] === target) {
                  out[k] = v;
                  count += 1;
                  if (limit && count >= limit) break;
                }
              }
              return Object.keys(out).length ? out : null;
            };
            return {
              limitToFirst(n) {
                return {
                  async once() {
                    const out = filterVal(n);
                    return { exists: () => out !== null, val: () => out };
                  }
                };
              },
              async once() {
                const out = filterVal(null);
                return { exists: () => out !== null, val: () => out };
              }
            };
          }
        };
      },
      clearAll() {
        for (const key of Object.keys(store)) delete store[key];
      }
    };
    return api;
  }

  return {
    ref: (p = '') => makeRef(p),
    _isMock: true,
  };
}

/**
 * Initializes and returns the Firebase Realtime Database instance.
 */
function getRtdb() {
  if (_rtdb) return _rtdb;

  const databaseURL = process.env.FIREBASE_DATABASE_URL || DEFAULT_DATABASE_URL;
  const serviceAccount = loadServiceAccount();
  const hasEmulator = Boolean(process.env.FIREBASE_DATABASE_EMULATOR_HOST);
  const hasADC = Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS);
  const forceMock = process.env.FIREBASE_USE_MOCK === 'true';
  const isTest = process.env.NODE_ENV === 'test' || process.execArgv.some((arg) => arg.startsWith('--test'));

  if (forceMock || (isTest && !serviceAccount && !hasEmulator && !hasADC)) {
    _mockMode = true;
    _rtdb = createInMemoryRtdb();
    return _rtdb;
  }

  if (!serviceAccount && !hasEmulator && !hasADC) {
    throw new Error(
      'Firebase credentials not configured. Place serviceAccountKey.json in backend/ ' +
      'or set FIREBASE_SERVICE_ACCOUNT_PATH / FIREBASE_SERVICE_ACCOUNT_JSON in backend/.env ' +
      `to connect to ${databaseURL}.`
    );
  }

  if (getApps().length === 0) {
    if (serviceAccount) {
      initializeApp({
        credential: cert(serviceAccount),
        databaseURL,
      });
    } else if (hasADC) {
      initializeApp({
        credential: applicationDefault(),
        databaseURL,
      });
    } else {
      // Firebase RTDB Emulator mode
      initializeApp({
        projectId: process.env.FIREBASE_PROJECT_ID || 'traco2-e777c',
        databaseURL,
      });
    }
  }

  _rtdb = getDatabase();
  return _rtdb;
}

function getRtdbMode() {
  if (!_rtdb) getRtdb();
  if (_mockMode) return 'in-memory-mock';
  if (process.env.FIREBASE_DATABASE_EMULATOR_HOST) return 'firebase-emulator';
  return 'firebase-rtdb';
}

module.exports = {
  getRtdb,
  getRtdbMode,
  isMockRtdb: () => {
    if (!_rtdb) getRtdb();
    return _mockMode;
  },
  DEFAULT_DATABASE_URL,
};
