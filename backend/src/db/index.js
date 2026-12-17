const { getRtdb, isMockRtdb } = require('./firebase');

/**
 * Normalizes numeric IDs so RTDB queries (which are type-strict) match consistently.
 */
function normalizeId(id) {
  if (id === null || id === undefined) return id;
  const str = String(id).trim();
  if (/^\d+$/.test(str)) return Number(str);
  return id;
}

/**
 * Converts a Firebase RTDB snapshot value (which may be a sparse array or map)
 * into a clean array of non-null objects.
 */
function snapshotToArray(val) {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val.filter((item) => item !== null && item !== undefined);
  }
  return Object.values(val).filter((item) => item !== null && item !== undefined);
}

/**
 * Strips undefined values from an object before writing to Firebase RTDB
 * (RTDB rejects `undefined` property values).
 */
function sanitizeRecord(obj) {
  const clean = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v !== undefined) {
      clean[k] = v;
    }
  }
  return clean;
}

const db = {
  get isMock() {
    return isMockRtdb();
  },

  ref(path = '') {
    return getRtdb().ref(path);
  },

  /**
   * Atomically generates the next integer ID for a collection in RTDB.
   */
  async nextId(collection) {
    const counterRef = getRtdb().ref(`_counters/${collection}`);
    const result = await counterRef.transaction((current) => (current || 0) + 1);
    return result.snapshot.val();
  },

  /**
   * Fetches all records in a collection.
   */
  async getAll(collection) {
    const snap = await getRtdb().ref(collection).once('value');
    return snapshotToArray(snap.val());
  },

  /**
   * Fetches a single record by its integer or string key.
   */
  async getById(collection, id) {
    if (id === null || id === undefined || id === '') return null;
    const snap = await getRtdb().ref(`${collection}/${id}`).once('value');
    return snap.val() || null;
  },

  /**
   * Alias for reading a keyed entry (e.g. user_profile/<userId>, user_badges/<uid>_<bid>).
   */
  async getByKey(collection, key) {
    return this.getById(collection, key);
  },

  /**
   * Inserts a new record with an auto-incremented integer `id`.
   */
  async insert(collection, data) {
    const id = await this.nextId(collection);
    const record = sanitizeRecord({ ...data, id });
    await getRtdb().ref(`${collection}/${id}`).set(record);
    return record;
  },

  /**
   * Writes/overwrites a record at an explicit key (e.g. composite key or 1:1 user_id key).
   */
  async setByKey(collection, key, data) {
    const record = sanitizeRecord(data);
    await getRtdb().ref(`${collection}/${key}`).set(record);
    return record;
  },

  /**
   * Updates an existing record by ID and returns the updated record (or null if missing).
   */
  async update(collection, id, patch) {
    const existing = await this.getById(collection, id);
    if (!existing) return null;
    const cleanPatch = sanitizeRecord(patch);
    await getRtdb().ref(`${collection}/${id}`).update(cleanPatch);
    return { ...existing, ...cleanPatch };
  },

  /**
   * Upserts a keyed record (merges with existing fields if present).
   */
  async upsertByKey(collection, key, data) {
    const clean = sanitizeRecord(data);
    await getRtdb().ref(`${collection}/${key}`).update(clean);
    return this.getById(collection, key);
  },

  /**
   * Removes a record by ID/key. Returns true if it existed.
   */
  async remove(collection, id) {
    const existing = await this.getById(collection, id);
    if (!existing) return false;
    await getRtdb().ref(`${collection}/${id}`).remove();
    return true;
  },

  /**
   * Finds the first record matching either a field/value pair or a predicate function.
   */
  async findOne(collection, fieldOrPredicate, value) {
    if (typeof fieldOrPredicate === 'function') {
      const all = await this.getAll(collection);
      return all.find(fieldOrPredicate) || null;
    }
    const snap = await getRtdb()
      .ref(collection)
      .orderByChild(fieldOrPredicate)
      .equalTo(value)
      .limitToFirst(1)
      .once('value');
    const items = snapshotToArray(snap.val());
    return items[0] || null;
  },

  /**
   * Finds all records matching either a field/value pair or a predicate function.
   */
  async findMany(collection, fieldOrPredicate, value) {
    if (typeof fieldOrPredicate === 'function') {
      const all = await this.getAll(collection);
      return all.filter(fieldOrPredicate);
    }
    const snap = await getRtdb()
      .ref(collection)
      .orderByChild(fieldOrPredicate)
      .equalTo(value)
      .once('value');
    return snapshotToArray(snap.val());
  },

  /**
   * Removes all records in a collection matching a field/value pair using a multi-path update.
   */
  async removeByField(collection, field, value) {
    const snap = await getRtdb()
      .ref(collection)
      .orderByChild(field)
      .equalTo(value)
      .once('value');
    const raw = snap.val();
    if (!raw) return 0;

    const updates = {};
    let count = 0;
    for (const [k, v] of Object.entries(raw)) {
      if (v !== null && v !== undefined) {
        updates[k] = null;
        count += 1;
      }
    }
    if (count > 0) {
      await getRtdb().ref(collection).update(updates);
    }
    return count;
  },

  /**
   * Clears all collections in mock mode (used in test setup/teardown).
   */
  async clearAllMock() {
    const rtdb = getRtdb();
    if (rtdb._isMock) {
      rtdb.ref('').clearAll();
    }
  },
};

module.exports = {
  ...db,
  normalizeId,
  snapshotToArray,
  sanitizeRecord,
};
