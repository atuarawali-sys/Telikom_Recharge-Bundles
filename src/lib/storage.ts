import type { RechargeData, StoredDataset } from '../types/recharge';
import { DAY_MS } from './dateAndFormat';

const DB_NAME = 'recharge-explorer';
const STORE_NAME = 'kv';
const LAST_KEY = 'last';

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE_NAME)) {
          req.result.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbGet(): Promise<StoredDataset | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const st = tx.objectStore(STORE_NAME);
      const getReq = st.get(LAST_KEY);
      getReq.onsuccess = () => resolve((getReq.result as StoredDataset | undefined) ?? null);
      getReq.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbPut(val: StoredDataset): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const st = tx.objectStore(STORE_NAME);
      st.put(val, LAST_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbClear(): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const st = tx.objectStore(STORE_NAME);
      st.delete(LAST_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export function getLastDayIndex(data: RechargeData): number {
  let last = 0;
  const scan = (rows?: { [0]: number }[]) => {
    if (!rows) return;
    for (const r of rows) {
      if (r[0] > last) last = r[0];
    }
  };
  if (data.rech?.rows.length) {
    scan(data.rech.rows);
  } else {
    scan(data.chan?.rows);
    scan(data.card?.rows);
    scan(data.bund?.rows);
  }
  return last;
}

export async function tryLoadHostedJson(): Promise<{ data: StoredDataset; message: string } | null> {
  try {
    const names = ['rech', 'chan', 'card', 'bund', 'subs'] as const;
    const out: Record<string, unknown> = {};
    for (const n of names) {
      const res = await fetch(`/${n}.json`);
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('json')) return null;
      out[n] = await res.json();
    }
    const hostedData = out as RechargeData;
    const pubD0 = Date.UTC(2022, 0, 1);
    const cached = await idbGet();
    if (cached?.out?.rech?.rows?.length && hostedData.rech?.rows?.length) {
      const cl = getLastDayIndex(cached.out);
      const pl = getLastDayIndex(hostedData);
      const cachedLast = cached.d0 + cl * DAY_MS;
      const pubLast = pubD0 + pl * DAY_MS;
      if (cachedLast > pubLast) {
        return { data: cached, message: 'Showing the files you loaded last' };
      }
    }
    return { data: { d0: pubD0, out: hostedData }, message: '' };
  } catch {
    return null;
  }
}
