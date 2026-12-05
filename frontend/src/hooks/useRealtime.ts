import { useEffect, useRef } from 'react';
import { subscribeRealtime } from '../services/api';

export function useRealtime(
  enabled: boolean,
  onEvent: (event: string, payload: Record<string, unknown>) => void
) {
  const cbRef = useRef(onEvent);
  cbRef.current = onEvent;

  useEffect(() => {
    if (!enabled) return;
    const unsub = subscribeRealtime((ev, payload) => {
      cbRef.current(ev, payload);
    });
    return unsub;
  }, [enabled]);
}
