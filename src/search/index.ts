/** What the search and the glossary page know without loading the lessons; index.json is written by `pnpm index`. */
export interface SearchIndex {
    /** For each glossary term, the lessons whose texts use it, in the library's order. */
    terms: Record<string, string[]>;
}

/** The index, fetched when the search or the glossary page first needs it. */
export const loadIndex = () => import("./index.json").then((module) => module.default as SearchIndex);
