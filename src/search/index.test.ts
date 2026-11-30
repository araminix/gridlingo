import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import english from "@/glossary/en.json";
import { termPattern, termsIn } from "@/glossary/glossary";
import { CATALOG } from "@/lessons/catalog";
import type { Lesson } from "@/lessons/types";

// The glossary page says where each term is used, and the search finds a message by its technical name, without loading
// every lesson to find out: both are worked out here and kept in index.json. This test fails when a lesson or the glossary changed and the file did not: `pnpm index` writes
// it again.

const texts = import.meta.glob<unknown>("../lessons/*/en.json", { eager: true, import: "default" });
// Tests run from the project's folder
const lessons = import.meta.glob<Lesson>("../lessons/*/lesson.ts", { eager: true, import: "lesson" });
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
    // Each message name once per lesson, at the step where it is first sent
    const messages: [lesson: string, step: number, steps: number, name: string][] = [];
    for (const meta of CATALOG) {
        const lesson = lessons[`../lessons/${meta.id}/lesson.ts`]!;
        const seen = new Set<string>();
        for (const frame of lesson.frames) {
            if (seen.has(frame.name)) continue;
            seen.add(frame.name);
            messages.push([meta.id, lesson.steps.findIndex((step) => step.id === frame.step) + 1, lesson.steps.length, frame.name]);
        }
    }
    return { terms, messages };
}

describe("the search index", () => {
    it("is up to date with the lessons and the glossary (pnpm index writes it)", () => {
        const { terms, messages } = build();
        // One message per line keeps the file's changes readable
        const text = `{\n "terms": ${JSON.stringify(terms, null, 1).replace(/\n/g, "\n ")},\n "messages": [\n${messages.map((message) => `  ${JSON.stringify(message)}`).join(",\n")}\n ]\n}\n`;
        if (process.env.UPDATE_INDEX) writeFileSync(FILE, text);
        expect(readFileSync(FILE, "utf8")).toBe(text);
    });
});
