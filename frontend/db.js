/**
 * Swasth-Vani IndexedDB Persistence Layer (db.js)
 * Stores screening records locally for zero-loss offline queuing and dashboard caching.
 */

(function (global) {
  'use strict';

  const DB_NAME = 'swasth_vani_db';
  const DB_VERSION = 1;
  const STORE_NAME = 'screenings';

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in global)) {
        reject(new Error('IndexedDB is not supported in this browser.'));
        return;
      }

      const request = global.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'record_id' });
          store.createIndex('sync_status', 'sync_status', { unique: false });
          store.createIndex('created_at', 'created_at', { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB.'));
    });
  }

  function runTransaction(mode, callback) {
    return openDatabase().then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, mode);
          const store = tx.objectStore(STORE_NAME);
          let result;

          try {
            result = callback(store, tx);
          } catch (err) {
            reject(err);
            return;
          }

          tx.oncomplete = () => {
            db.close();
            resolve(result && typeof result === 'object' && 'result' in result ? result.result : result);
          };

          tx.onerror = () => {
            db.close();
            reject(tx.error || new Error('IndexedDB transaction failed.'));
          };

          tx.onabort = () => {
            db.close();
            reject(tx.error || new Error('IndexedDB transaction aborted.'));
          };
        })
    );
  }

  function sortNewestFirst(records) {
    return records.slice().sort((a, b) => {
      const timeA = Date.parse(a.created_at || '') || 0;
      const timeB = Date.parse(b.created_at || '') || 0;
      return timeB - timeA;
    });
  }

  async function saveRecord(record) {
    return runTransaction('readwrite', (store) => {
      store.put(record);
      return record;
    });
  }

  async function getAllRecords() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();

      req.onsuccess = () => {
        db.close();
        resolve(sortNewestFirst(req.result || []));
      };

      req.onerror = () => {
        db.close();
        reject(req.error || new Error('Failed to read records from IndexedDB.'));
      };
    });
  }

  async function getPendingRecords() {
    const all = await getAllRecords();
    return all.filter((item) => item.sync_status === 'pending');
  }

  async function markRecordsSynced(recordIds, syncedAtIso) {
    if (!Array.isArray(recordIds) || recordIds.length === 0) return 0;

    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      let updatedCount = 0;

      recordIds.forEach((id) => {
        const getReq = store.get(id);
        getReq.onsuccess = () => {
          const existing = getReq.result;
          if (existing) {
            existing.sync_status = 'synced';
            existing.synced_at = syncedAtIso || new Date().toISOString();
            store.put(existing);
            updatedCount += 1;
          }
        };
      });

      tx.oncomplete = () => {
        db.close();
        resolve(updatedCount);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('Failed to mark records synced.'));
      };
    });
  }

  async function mergeSyncedRecords(serverRecords) {
    if (!Array.isArray(serverRecords)) return;
    const serverIds = new Set(serverRecords.map((r) => r.record_id));
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);

      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const existingRecords = getAllReq.result || [];
        const existingMap = new Map(existingRecords.map((item) => [item.record_id, item]));

        existingRecords.forEach((existing) => {
          // Remove stale synced cache entries if cleared on server, while always preserving pending local queue
          if (existing.sync_status === 'synced' && !serverIds.has(existing.record_id)) {
            store.delete(existing.record_id);
          }
        });

        serverRecords.forEach((srv) => {
          const prev = existingMap.get(srv.record_id);
          const hasPendingReview = Boolean(prev && prev.review_pending);
          store.put({
            ...srv,
            review_status: hasPendingReview ? prev.review_status : srv.review_status,
            phc_note: hasPendingReview ? prev.phc_note : srv.phc_note,
            review_pending: hasPendingReview,
            sync_status: 'synced'
          });
        });
      };

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('Failed to cache synced records.'));
      };
    });
  }

  async function clearAllRecords() {
    return runTransaction('readwrite', (store) => {
      store.clear();
      return true;
    });
  }

  async function getPendingReviewRecords() {
    const all = await getAllRecords();
    return all.filter((item) => item.sync_status === 'synced' && item.review_pending === true);
  }

  async function updateRecordReview(recordId, reviewStatus, phcNote, options = {}) {
    const reviewPending = Boolean(options.reviewPending);
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      let updated = null;
      const getReq = store.get(recordId);
      getReq.onsuccess = () => {
        const existing = getReq.result;
        if (existing) {
          existing.review_status = reviewStatus;
          existing.phc_note = phcNote || '';
          existing.review_pending = reviewPending;
          store.put(existing);
          updated = existing;
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve(updated);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('Failed to update local review status.'));
      };
    });
  }

  global.SwasthDB = {
    saveRecord,
    getAllRecords,
    getPendingRecords,
    getPendingReviewRecords,
    markRecordsSynced,
    mergeSyncedRecords,
    clearAllRecords,
    updateRecordReview
  };
})(window);
