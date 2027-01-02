import { FROZEN_PROPERTY_MESSAGE, isFrozenPropertyError } from './supabaseErrors';

const DB_NAME = 'nginep_offline_db';
const DB_VERSION = 1;
const STORE_LEDGER_CACHE = 'ledger_cache';
const STORE_SYNC_QUEUE = 'sync_queue';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_LEDGER_CACHE)) {
        const ledgerStore = db.createObjectStore(STORE_LEDGER_CACHE, { keyPath: 'id' });
        ledgerStore.createIndex('by_property', 'property_id', { unique: false });
        ledgerStore.createIndex('by_mutation_id', 'client_mutation_id', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_SYNC_QUEUE)) {
        const queueStore = db.createObjectStore(STORE_SYNC_QUEUE, { keyPath: 'queue_id' });
        queueStore.createIndex('by_status', 'status', { unique: false });
        queueStore.createIndex('by_created_at', 'created_at', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function createMutationId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `mut_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function cacheLedgerSnapshot(propertyId, serverRows = []) {
  if (!propertyId) return;
  const db = await openDb();
  const tx = db.transaction([STORE_LEDGER_CACHE], 'readwrite');
  const store = tx.objectStore(STORE_LEDGER_CACHE);
  const idx = store.index('by_property');
  const existing = await reqToPromise(idx.getAll(propertyId));

  const serverMutationIds = new Set(
    serverRows.map((r) => r.client_mutation_id).filter(Boolean)
  );

  for (const row of existing) {
    const isPending = row._sync_status === 'pending';
    if (!isPending || (row.client_mutation_id && serverMutationIds.has(row.client_mutation_id))) {
      store.delete(row.id);
    }
  }

  for (const row of serverRows) {
    store.put({
      ...row,
      _sync_status: 'synced',
    });
  }

  await txDone(tx);
  db.close();
}

export async function getCachedLedger(propertyId) {
  if (!propertyId) return [];
  const db = await openDb();
  const tx = db.transaction([STORE_LEDGER_CACHE], 'readonly');
  const store = tx.objectStore(STORE_LEDGER_CACHE);
  const idx = store.index('by_property');
  const rows = await reqToPromise(idx.getAll(propertyId));
  db.close();

  return rows.sort((a, b) => {
    const dA = String(a.entry_date || a.created_at || '');
    const dB = String(b.entry_date || b.created_at || '');
    if (dA !== dB) return dB.localeCompare(dA);
    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });
}

export async function enqueueLedgerInsert(payload) {
  const clientMutationId = payload.client_mutation_id || createMutationId();
  const localId = `local_${clientMutationId}`;
  const nowIso = new Date().toISOString();

  const finalPayload = {
    ...payload,
    client_mutation_id: clientMutationId,
  };

  const queueItem = {
    queue_id: clientMutationId,
    client_mutation_id: clientMutationId,
    property_id: finalPayload.property_id,
    action: 'insert_ledger_entry',
    payload: finalPayload,
    status: 'pending',
    retries: 0,
    last_error: null,
    created_at: nowIso,
  };

  const localLedgerRow = {
    ...finalPayload,
    id: localId,
    created_at: nowIso,
    _sync_status: 'pending',
  };

  const db = await openDb();
  const tx = db.transaction([STORE_SYNC_QUEUE, STORE_LEDGER_CACHE], 'readwrite');
  tx.objectStore(STORE_SYNC_QUEUE).put(queueItem);
  tx.objectStore(STORE_LEDGER_CACHE).put(localLedgerRow);
  await txDone(tx);
  db.close();

  return localLedgerRow;
}

export async function getPendingQueueItems() {
  const db = await openDb();
  const tx = db.transaction([STORE_SYNC_QUEUE], 'readonly');
  const store = tx.objectStore(STORE_SYNC_QUEUE);
  const all = await reqToPromise(store.getAll());
  db.close();

  return all
    .filter((i) => i.status === 'pending' || i.status === 'conflict')
    .sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
}

export async function getConflictQueueItems(propertyId = '') {
  const items = await getPendingQueueItems();
  return items.filter(
    (i) => i.status === 'conflict' && (!propertyId || i.property_id === propertyId)
  );
}

export async function retryConflictLedgerEntry(queueId) {
  if (!queueId) return null;
  const db = await openDb();
  const tx = db.transaction([STORE_SYNC_QUEUE, STORE_LEDGER_CACHE], 'readwrite');
  const queueStore = tx.objectStore(STORE_SYNC_QUEUE);
  const ledgerStore = tx.objectStore(STORE_LEDGER_CACHE);

  const item = await reqToPromise(queueStore.get(queueId));
  if (!item) {
    await txDone(tx);
    db.close();
    return null;
  }

  const clientMutationId = item.client_mutation_id || item.queue_id;
  const updatedItem = {
    ...item,
    status: 'pending',
    retries: 0,
    last_error: null,
  };
  queueStore.put(updatedItem);

  const localId = `local_${clientMutationId}`;
  const existingLocal = await reqToPromise(ledgerStore.get(localId));
  if (existingLocal) {
    ledgerStore.put({ ...existingLocal, _sync_status: 'pending' });
  } else if (item.payload) {
    ledgerStore.put({
      ...item.payload,
      id: localId,
      created_at: item.created_at || new Date().toISOString(),
      _sync_status: 'pending',
    });
  }

  await txDone(tx);
  db.close();
  return updatedItem;
}

export async function discardPendingLedgerEntry({ id, clientMutationId } = {}) {
  const db = await openDb();
  const tx = db.transaction([STORE_SYNC_QUEUE, STORE_LEDGER_CACHE], 'readwrite');
  const queueStore = tx.objectStore(STORE_SYNC_QUEUE);
  const ledgerStore = tx.objectStore(STORE_LEDGER_CACHE);

  const localId = id || (clientMutationId ? `local_${clientMutationId}` : '');
  if (localId) {
    ledgerStore.delete(localId);
  }

  if (clientMutationId) {
    queueStore.delete(clientMutationId);

    const mutIdx = ledgerStore.index('by_mutation_id');
    const matchedRows = await reqToPromise(mutIdx.getAll(clientMutationId));
    for (const row of matchedRows) {
      if (row._sync_status === 'pending') {
        ledgerStore.delete(row.id);
      }
    }
  }

  await txDone(tx);
  db.close();
}

export async function discardConflictLedgerEntry(item) {
  if (!item) return;
  const clientMutationId = item.client_mutation_id || item.queue_id;
  await discardPendingLedgerEntry({
    id: `local_${clientMutationId}`,
    clientMutationId,
  });
}

export async function flushLedgerQueue(supabaseClient) {
  const items = await getPendingQueueItems();
  if (items.length === 0) return { synced: 0, conflicts: 0, remaining: 0 };

  let synced = 0;
  let conflicts = 0;

  for (const item of items) {
    if (item.status === 'conflict') continue;

    try {
      const { data, error } = await supabaseClient
        .from('ledger_entries')
        .upsert(item.payload, { onConflict: 'client_mutation_id' })
        .select()
        .single();

      if (error) throw error;

      const db = await openDb();
      const tx = db.transaction([STORE_SYNC_QUEUE, STORE_LEDGER_CACHE], 'readwrite');
      tx.objectStore(STORE_SYNC_QUEUE).delete(item.queue_id);
      tx.objectStore(STORE_LEDGER_CACHE).delete(`local_${item.client_mutation_id}`);
      if (data) {
        tx.objectStore(STORE_LEDGER_CACHE).put({
          ...data,
          _sync_status: 'synced',
        });
      }
      await txDone(tx);
      db.close();
      synced += 1;
    } catch (err) {
      const msg = String(err?.message || err || '').toLowerCase();
      const isNetwork =
        msg.includes('failed to fetch') ||
        msg.includes('networkerror') ||
        msg.includes('load failed') ||
        msg.includes('offline');
      const isFrozen = isFrozenPropertyError(err);
      const nextError = isFrozen
        ? FROZEN_PROPERTY_MESSAGE
        : err?.message || String(err);

      const db = await openDb();
      const tx = db.transaction([STORE_SYNC_QUEUE], 'readwrite');
      tx.objectStore(STORE_SYNC_QUEUE).put({
        ...item,
        retries: (item.retries || 0) + 1,
        last_error: nextError,
        status: isNetwork ? 'pending' : 'conflict',
      });
      await txDone(tx);
      db.close();

      if (!isNetwork) {
        conflicts += 1;
      } else {
        break;
      }
    }
  }

  const remainingItems = await getPendingQueueItems();
  return { synced, conflicts, remaining: remainingItems.length };
}