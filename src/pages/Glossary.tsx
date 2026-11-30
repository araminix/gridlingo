import { Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { loadGlossary, type Glossary as Terms } from "@/glossary/glossary";
import { useI18n } from "@/i18n/i18n";
import { metaOf } from "@/lessons/catalog";
import { Link, useSearch } from "@/router";
import { loadIndex, type SearchIndex } from "@/search";

/** How many lessons a term names before the rest are only counted: "TCP" is used in most of them. */
const MOST = 6;

/**
 * Every term the lessons explain on a tap, on one page: A to Z, in the reader's language, with a filter and the lessons
 * that use each. ?q= sets the filter, so the search can open the page on a term.
 */
export function Glossary() {
    const { t, lang } = useI18n();
    const asked = new URLSearchParams(useSearch()).get("q") ?? "";
    const [query, setQuery] = useState(asked);
    const [terms, setTerms] = useState<Terms | null>(null);
    const [index, setIndex] = useState<SearchIndex | null>(null);
    useEffect(() => setQuery(asked), [asked]);

    useEffect(() => {
        let current = true;
        loadGlossary(lang).then((result) => current && setTerms(result));
        // Without the index the terms still read; they just do not say where they are used
        loadIndex().then(
            (result) => current && setIndex(result),
            () => undefined,
        );
        return () => {
            current = false;
        };
    }, [lang]);

    useEffect(() => {
        document.title = `${t("glossary.title")} · Gridlingo`;
        return () => {
            document.title = "Gridlingo";
        };
    }, [t]);

    const all = useMemo(() => Object.entries(terms ?? {}).sort(([a], [b]) => a.localeCompare(b, "en", { sensitivity: "base" })), [terms]);
    const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const shown = all.filter(([term, entry]) => {
        const text = `${term} ${entry.full} ${entry.plain}`.toLocaleLowerCase();
        return words.every((word) => text.includes(word));
    });
    const letterOf = (term: string) => (/^[a-z]/i.test(term) ? term[0]!.toUpperCase() : "#");
    const letters = [...new Set(shown.map(([term]) => letterOf(term)))];
    const jump = (letter: string) => document.getElementById(`letter-${letter}`)?.scrollIntoView({ block: "start" });

    return (
        <main id="main" className="space-y-3 px-3 py-3 sm:px-4" aria-busy={terms ? undefined : true}>
            <header className="flex flex-wrap items-end justify-between gap-3">
                <div className="space-y-1">
                    <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t("glossary.title")}</h1>
                    <p className="text-muted-foreground">{t("glossary.lead")}</p>
                </div>
                <div className="relative w-full sm:w-72">
                    <Search aria-hidden="true" className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("glossary.filter")} aria-label={t("glossary.filter")} className="h-9 bg-card ps-8" />
                </div>
            </header>

            {/* Terms are written in Latin letters in every language, so the letters run left to right */}
            <nav aria-label={t("glossary.letters")} dir="ltr" className="flex flex-wrap gap-1 rtl:justify-end">
                {letters.map((letter) => (
                    <button key={letter} type="button" onClick={() => jump(letter)} className="min-w-7 rounded-sm border bg-card px-1.5 py-0.5 font-mono text-xs font-medium text-muted-foreground outline-none hover:border-primary hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">
                        {letter}
                    </button>
                ))}
            </nav>

            {terms && !shown.length && <p className="text-muted-foreground">{t("search.empty")}</p>}
            <dl className="grid overflow-hidden rounded-xl border bg-card sm:grid-cols-2 xl:grid-cols-3" data-testid="terms">
                {shown.map(([term, entry], i) => {
                    const first = i === 0 || letterOf(shown[i - 1]![0]) !== letterOf(term);
                    const lessons = (index?.terms[term] ?? []).flatMap((id) => metaOf(id) ?? []);
                    return (
                        // -1px margins put each cell's top and start lines under its neighbours': one line between cells, none at the edges
                        <div key={term} id={first ? `letter-${letterOf(term)}` : undefined} className="-ms-px -mt-px scroll-mt-16 space-y-1 border-s border-t px-3 py-2.5">
                            <dt>
                                <span dir="ltr" className="font-mono font-bold text-primary">
                                    {term}
                                </span>{" "}
                                <span className="font-semibold">{entry.full}</span>
                            </dt>
                            <dd className="text-sm text-muted-foreground">{entry.plain}</dd>
                            {lessons.length > 0 && (
                                <dd className="text-xs">
                                    <span className="text-muted-foreground">{t("glossary.usedIn")}</span>{" "}
                                    {lessons.slice(0, MOST).map((meta, n) => (
                                        <span key={meta.id}>
                                            {n > 0 && ", "}
                                            <Link to={`/p/${meta.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
                                                {meta.name}
                                            </Link>
                                        </span>
                                    ))}
                                    {lessons.length > MOST && <span className="text-muted-foreground"> +{lessons.length - MOST}</span>}
                                </dd>
                            )}
                        </div>
                    );
                })}
            </dl>
        </main>
    );
}
