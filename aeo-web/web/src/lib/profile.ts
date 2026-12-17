// The home profile, plus a React hook for islands. Everything else lives in
// profile-core.ts so code that runs on every page does not pull in React.
import { useEffect, useState } from 'react';
import { EVENT, KEY, loadProfile } from './profile-core';
import type { Profile } from './engine';

export * from './profile-core';

/** React hook: the live profile. Starts empty on the server render, fills in on the client. */
export function useProfile(): Profile | null {
  const [p, setP] = useState<Profile | null>(null);
  useEffect(() => {
    setP(loadProfile());
    const on = (e: Event) => setP((e as CustomEvent<Profile>).detail);
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) setP(loadProfile()); };
    window.addEventListener(EVENT, on);
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener(EVENT, on); window.removeEventListener('storage', onStorage); };
  }, []);
  return p;
}
