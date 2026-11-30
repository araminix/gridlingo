import { useSyncExternalStore } from "react";
import { readStored, writeStored } from "./settings";

const KEY = "gridlingo.done";
const LAST = "gridlingo.last";
const listeners = new Set<() => void>();

/** Where the reader was last: a lesson, the step shown (1 is the first) and how many it has. */
export interface Place {
    id: string;
    step: number;
    steps: number;
}

const read = (): readonly string[] => {
    const stored = readStored(KEY);
    return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string") : [];
};
const readLast = (): Place | null => {
    const stored = readStored(LAST) as Partial<Place> | null | undefined;
    return stored && typeof stored.id === "string" && Number.isInteger(stored.step) && Number.isInteger(stored.steps) ? { id: stored.id, step: stored.step!, steps: stored.steps! } : null;
};
let done = read();
let last = readLast();

const tell = () => {
    for (const listener of listeners) listener();
};
const set = (next: readonly string[]) => {
    done = next;
    tell();
};

// Another tab finished a lesson, opened one or cleared the progress: this one shows it too
if (typeof addEventListener === "function") {
    addEventListener("storage", (event) => {
        if (event.key !== KEY && event.key !== LAST && event.key !== null) return;
        last = readLast();
        set(read());
    });
}

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

/** Marks a lesson as played to its last step, in this browser. */
export function finish(id: string) {
    // What other tabs stored since this one read it is kept
    const merged = [...new Set([...read(), ...done])];
    if (merged.includes(id) && merged.length === done.length) return;
    const next = merged.includes(id) ? merged : [...merged, id];
    writeStored(KEY, next);
    set(next);
}

/** Notes the lesson and the step on screen, so the library can offer to continue there. */
export function remember(place: Place) {
    if (last && last.id === place.id && last.step === place.step && last.steps === place.steps) return;
    last = place;
    writeStored(LAST, place);
    tell();
}

/** Forgets the finished lessons and the place: the reader starts over. */
export function reset() {
    try {
        localStorage.removeItem(KEY);
        localStorage.removeItem(LAST);
    } catch {
        // Storage is blocked: there was nothing kept to forget
    }
    last = null;
    set([]);
}

/** The lessons this browser has played to their last step. */
export const useDone = () => useSyncExternalStore(subscribe, () => done, () => done);

/** The lesson and step this browser showed last, if any. */
export const useLast = () => useSyncExternalStore(subscribe, () => last, () => last);
