import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import english from "@/glossary/en.json";
import { termPattern, termsIn } from "@/glossary/glossary";
import { CATALOG } from "@/lessons/catalog";

// The glossary page says where each term is used, without loading every lesson to find out: that is worked out here and
// kept in index.json. This test fails when a lesson or the glossary changed and the file did not: `pnpm index` writes
// it again.

const texts = import.meta.glob<unknown>("../lessons/*/en.json", { eager: true, import: "default" });
// Tests run from the project's folder
const FILE = resolve("src/search/index.json");

/** Every text of a lesson, whatever its place in the file. */
function* strings(value: unknown): Generator<string> {
    if (typeof value === "string") yield value;
    else if (value && typeof value === "object") for (const item of Object.values(value)) yield* strings(item);
}

function build() {
    const pattern = termPattern(english)!;
    const terms: Record<string, string[]> = {};
    for (const term of Object.keys(english).sort()) terms[term] = [];
    for (const meta of CATALOG) {
        const used = new Set<string>();
        for (const text of strings(texts[`../lessons/${meta.id}/en.json`])) for (const { term } of termsIn(text, pattern)) used.add(term);
        for (const term of used) terms[term]!.push(meta.id);
    }
    return { terms };
}

describe("the search index", () => {
    it("is up to date with the lessons and the glossary (pnpm index writes it)", () => {
        const text = `${JSON.stringify(build(), null, 1)}\n`;
        if (process.env.UPDATE_INDEX) writeFileSync(FILE, text);
        expect(readFileSync(FILE, "utf8")).toBe(text);
    });
});
