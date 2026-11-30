import { useSyncExternalStore } from "react";
import { readStored, writeStored } from "./settings";

const KEY = "gridlingo.done";
const listeners = new Set<() => void>();

const read = (): readonly string[] => {
    const stored = readStored(KEY);
    return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string") : [];
};
let done = read();

const set = (next: readonly string[]) => {
    done = next;
    for (const listener of listeners) listener();
};

// Another tab finished a lesson: this one shows it too
if (typeof addEventListener === "function") {
    addEventListener("storage", (event) => {
        if (event.key === KEY || event.key === null) set(read());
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

/** The lessons this browser has played to their last step. */
export const useDone = () => useSyncExternalStore(subscribe, () => done, () => done);
