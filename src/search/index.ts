/** What the search and the glossary page know without loading the lessons; index.json is written by `pnpm index`. */
export interface SearchIndex {
    /** For each glossary term, the lessons whose texts use it, in the library's order. */
    terms: Record<string, string[]>;
    /** Every frame's technical name, once per lesson: the lesson, the step that sends it (1 is the first), how many steps there are. */
    messages: [lesson: string, step: number, steps: number, name: string][];
}

/** The index, fetched when the search or the glossary page first needs it. */
export const loadIndex = () => import("./index.json").then((module) => module.default as unknown as SearchIndex);
