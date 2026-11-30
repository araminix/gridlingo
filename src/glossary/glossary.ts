import type { LanguageCode } from "@/i18n/languages";

/** A term readers may not know: its full name and one plain sentence. Terms are written the same in every language. */
export interface Entry {
    full: string;
    plain: string;
}
export type Glossary = Record<string, Entry>;

const files = import.meta.glob<Glossary>("./*.json", { import: "default" });

/** The glossary in the language, each entry falling back to English while a translation lacks it. */
export async function loadGlossary(lang: LanguageCode): Promise<Glossary> {
    const [english, translated] = await Promise.all([files["./en.json"]!(), lang === "en" ? undefined : files[`./${lang}.json`]?.()]);
    return translated ? { ...english, ...translated } : english;
}

const HEX_PAIR = /^[0-9A-F]{2}$/;
/** Bodies whose name starts a standard's number: "IEC 61850" is a name to read whole, not a term to explain. */
const BODIES = new Set(["IEC", "ISO", "IEEE", "IETF", "RFC", "ANSI", "TIA", "EN", "CiA", "NIST", "FIPS"]);
/** Whether a two-letter term ("CF", "AC") sits in a run of hex bytes, where it is a byte, not the term. */
function insideBytes(text: string, at: number, term: string) {
    if (!HEX_PAIR.test(term)) return false;
    return /(^|\s)[0-9A-F]{2} $/.test(text.slice(Math.max(0, at - 4), at)) || /^ [0-9A-F]{2}(\s|$)/.test(text.slice(at + 2, at + 6));
}

/** The glossary's terms in a text, in order, each with its place: not a byte among hex bytes, not a standard's body before its number. */
export function* termsIn(text: string, pattern: RegExp): Generator<{ term: string; at: number }> {
    for (const match of text.matchAll(pattern)) {
        const term = match[0];
        if (insideBytes(text, match.index, term) || (BODIES.has(term) && /^[ -]?\d/.test(text.slice(match.index + term.length)))) continue;
        yield { term, at: match.index };
    }
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Finds the terms in a text: whole tokens only, so "ACK" is not found in "ACKs" or in "C_IC_NA_1". Longest first.
 * Only Latin letters and digits make a token longer: in "RTU가" or "RTUは" the particle follows without a space, and
 * the term is still found.
 */
export function termPattern(glossary: Glossary): RegExp | null {
    const terms = Object.keys(glossary).sort((a, b) => b.length - a.length);
    return terms.length ? new RegExp(`(?<![\\p{Script=Latin}\\p{N}_$])(?:${terms.map(escape).join("|")})(?![\\p{Script=Latin}\\p{N}_$])`, "gu") : null;
}
