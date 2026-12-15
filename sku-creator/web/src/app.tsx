import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, getActor, setActor as persistActor, type AuthMe, type Checker } from './lib/api';
import { LOOK } from './lib/look';

interface AppCtx {
  actor: string;
  setActor: (a: string) => void;
  notify: (msg: string, kind?: 'error' | 'info') => void;
  /** the Category team: the checkers who approve versions into the live catalogue */
  team: Checker[];
  setTeam: (t: Checker[]) => void;
  /** is this person on the Category team */
  isChecker: (name?: string) => boolean;
  /** may this checker approve versions they worked on (the team marks who; db/migrations/013) */
  canSelfApprove: (name?: string) => boolean;
  /** which hat a checker who also makes SKUs is wearing: as checker they may approve their own changes */
  mode: 'maker' | 'checker';
  setMode: (m: 'maker' | 'checker') => void;
  /** sign-in: on once anyone has a passphrase; then the signed-in person is who acts */
  auth: AuthMe | null;
  reloadAuth: () => Promise<void>;
  /** hide what is discontinued, everywhere: only what is live today, open or closed to new designs; on unless turned off (PD, 25 Oct 2026) */
  hideGone: boolean;
  setHideGone: (b: boolean) => void;
}

const Ctx = createContext<AppCtx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [actor, setActorState] = useState(getActor());
  const [toast, setToast] = useState<{ msg: string; kind: 'error' | 'info'; id: number } | null>(null);
  const notify = useCallback((msg: string, kind: 'error' | 'info' = 'info') => {
    const id = Date.now();
    setToast({ msg, kind, id });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), kind === 'error' ? 7000 : 3000);
  }, []);
  const setActor = (a: string) => { setActorState(a); persistActor(a); };
  const [auth, setAuth] = useState<AuthMe | null>(null);
  const reloadAuth = useCallback(async () => {
    const a = await api.authMe().catch(() => null);
    setAuth(a);
    // signed in: the header name is the person's (the server records them whatever is sent)
    if (a?.required && a.name) { setActorState(a.name); persistActor(a.name); }
  }, []);
  useEffect(() => { void reloadAuth(); }, [reloadAuth]);
  const [team, setTeam] = useState<Checker[]>([]);
  useEffect(() => { api.team().then(setTeam).catch(() => setTeam([])); }, []);
  const isChecker = useCallback((name?: string) => {
    const n = (name ?? actor ?? '').trim().toLowerCase();
    return !!n && team.some((m) => m.name.toLowerCase() === n);
  }, [team, actor]);
  const canSelfApprove = useCallback((name?: string) => {
    const n = (name ?? actor ?? '').trim().toLowerCase();
    return !!n && team.some((m) => m.name.toLowerCase() === n && !!m.self_approve);
  }, [team, actor]);
  const [mode, setModeState] = useState<'maker' | 'checker'>(() => { try { return localStorage.getItem('sku-creator.mode') === 'checker' ? 'checker' : 'maker'; } catch { return 'maker'; } });
  const setMode = (m: 'maker' | 'checker') => { setModeState(m); try { localStorage.setItem('sku-creator.mode', m); } catch { /* private mode */ } };
  // look only: always hidden (server/src/lookOnly.ts never sends them either)
  const [hideGone, setHideGoneState] = useState(() => { if (LOOK) return true; try { return localStorage.getItem('sku-creator.hide-discontinued') !== '0'; } catch { return true; } });
  const setHideGone = (b: boolean) => { if (LOOK) return; setHideGoneState(b); try { localStorage.setItem('sku-creator.hide-discontinued', b ? '1' : '0'); } catch { /* private mode */ } };
  return (
    <Ctx.Provider value={{ actor: auth?.required ? auth.name ?? 'guest' : actor || 'creator', setActor, notify, team, setTeam, isChecker, canSelfApprove, mode, setMode, auth, reloadAuth, hideGone, setHideGone }}>
      {children}
      {toast && <div className={`toast ${toast.kind}`} role="status" onClick={() => setToast(null)}>{toast.msg}</div>}
    </Ctx.Provider>
  );
}

export function useApp(): AppCtx & { rawActor: string } {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside AppProvider');
  return { ...c, rawActor: getActor() };
}
