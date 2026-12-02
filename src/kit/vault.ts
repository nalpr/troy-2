/**
 * Document-shaped persistence. The one existing ad-hoc save (`troy2-muted` in
 * localStorage) is now a World document, loaded only through validated
 * `prepareRestore`. A corrupt or foreign payload is refused whole and the
 * default (unmuted) document stays.
 */
import {
  emptyWorld,
  transformAt,
  WorldExecution,
  WorldRejected,
  type WorldDocument,
} from "../engine";

const PREFS = "prefs";
const KEY = "troy2-prefs";
const LEGACY = "troy2-muted";

function prefsDoc(muted: boolean): WorldDocument {
  const doc = emptyWorld(PREFS);
  return {
    ...doc,
    nodes: muted ? [{ id: "muted", kind: "muted", parent: null, pose: transformAt(0, 0) }] : [],
  };
}

function execution(): WorldExecution | undefined {
  const opened = WorldExecution.open([prefsDoc(false)]);
  return opened instanceof WorldRejected ? undefined : opened;
}

function readMuted(ex: WorldExecution): boolean {
  return !!ex.read(PREFS)?.document.nodes.some((n) => n.id === "muted");
}

function write(ex: WorldExecution, muted: boolean): boolean {
  const prepared = ex.prepareRestore(PREFS, JSON.stringify(prefsDoc(muted)));
  if (prepared instanceof WorldRejected) return false;
  const committed = ex.commit(prepared);
  if (committed instanceof WorldRejected) return false;
  const exported = ex.export(PREFS);
  if (typeof exported !== "string") return false;
  try {
    localStorage.setItem(KEY, exported);
    localStorage.removeItem(LEGACY);
  } catch {
    return false;
  }
  return true;
}

function load(): { muted: boolean; store: (muted: boolean) => void } {
  const ex = execution();
  if (!ex) return { muted: false, store: () => undefined };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const prepared = ex.prepareRestore(PREFS, raw);
      if (prepared instanceof WorldRejected) {
        // Corrupt save: keep the default unmuted document.
      } else {
        const committed = ex.commit(prepared);
        if (!(committed instanceof WorldRejected)) {
          return { muted: readMuted(ex), store: (muted) => write(ex, muted) };
        }
      }
    } else if (localStorage.getItem(LEGACY) === "1") {
      write(ex, true);
    }
  } catch {
    /* private mode or blocked storage: in-memory only */
  }
  return { muted: readMuted(ex), store: (muted) => write(ex, muted) };
}

const vault = load();
export const mutedFromVault = () => vault.muted;
export const storeMuted = (muted: boolean) => {
  vault.muted = muted;
  vault.store(muted);
};
