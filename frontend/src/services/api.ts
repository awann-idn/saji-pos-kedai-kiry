const API_BASE = import.meta.env.VITE_API_URL || '';

const memCache = new Map<string, unknown>();

export function readClientCache<T>(key: string): T | null {
  if (memCache.has(key)) return memCache.get(key) as T;
  try {
    const raw = localStorage.getItem(`saji_cache_${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as T;
    memCache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function writeClientCache<T>(key: string, value: T): void {
  memCache.set(key, value);
  try {
    localStorage.setItem(`saji_cache_${key}`, JSON.stringify(value));
  } catch {
    // ignore storage quota
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export function subscribeRealtime(
  onEvent: (event: string, payload: Record<string, unknown>) => void
): () => void {
  const es = new EventSource(`${API_BASE}/api/events`, { withCredentials: true });
  const events = [
    'order:created',
    'order:updated',
    'kds:updated',
    'table:updated',
    'menu:updated',
    'stock:updated',
    'shift:updated',
  ];

  for (const ev of events) {
    es.addEventListener(ev, (e) => {
      try {
        const parsed = JSON.parse((e as MessageEvent).data);
        onEvent(ev, parsed.payload || {});
      } catch {
        onEvent(ev, {});
      }
    });
  }

  return () => es.close();
}
