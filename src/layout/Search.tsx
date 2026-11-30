import { Search as SearchIcon } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";
import { loadGlossary, type Glossary } from "@/glossary/glossary";
import { useI18n, type MessageKey } from "@/i18n/i18n";
import { CATALOG, GROUPS, metaOf } from "@/lessons/catalog";
import type { Meta } from "@/lessons/types";
import { navigate } from "@/router";
import { loadIndex, type SearchIndex } from "@/search";

// One search for the whole site: every button opens the same dialog
const listeners = new Set<() => void>();
let open = false;
const setOpen = (value: boolean) => {
    open = value;
    for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

/** A button that opens the search: compact for the header, wide for the home page. */
export function SearchButton({ wide = false }: { wide?: boolean }) {
    const { t } = useI18n();
    return wide ? (
        <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex h-12 w-full max-w-xl items-center gap-3 rounded-xl border bg-card px-4 text-start text-muted-foreground outline-none hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring"
        >
            <SearchIcon className="size-4.5 shrink-0" />
            <span className="min-w-0 flex-1 truncate">{t("search.placeholder")}</span>
            <Kbd className="max-sm:hidden">Ctrl K</Kbd>
        </button>
    ) : (
        <Button variant="outline" onClick={() => setOpen(true)} aria-label={t("search.label")} className="h-9 justify-start gap-2 px-3 text-muted-foreground sm:w-40 xl:w-64">
            <SearchIcon />
            <span className="flex-1 text-start max-sm:sr-only">{t("search.label")}</span>
            <Kbd className="max-sm:hidden">Ctrl K</Kbd>
        </Button>
    );
}

/** The words a protocol is found by, in the reader's language: its name, how it travels, its summary, its devices. */
export function wordsOf(meta: Meta, t: ReturnType<typeof useI18n>["t"]): string[] {
    return [meta.name, meta.wire, t(`lesson.${meta.id}.summary` as MessageKey), ...meta.devices.map((device) => t(`device.${device}` as MessageKey))];
}

/** Whether a text holds every word asked for (both in lower case). */
const holds = (text: string, asked: readonly string[]) => asked.every((word) => text.includes(word));
/** No more than this many glossary terms are listed: the glossary page has them all. */
const MOST = 8;

/**
 * The search dialog, once per page: finds a protocol by its name, its port, the devices it is met on or what it does,
 * a glossary term by its letters or its full name, and a message by its technical name. Only what holds every word typed is listed (no loose matches).
 * Ctrl K or ⌘ K opens it, and "/" when no field has the focus.
 */
export function SearchDialog() {
    const { t, lang } = useI18n();
    const isOpen = useSyncExternalStore(subscribe, () => open, () => false);
    const [query, setQuery] = useState("");
    const [terms, setTerms] = useState<Glossary>({});
    const [index, setIndex] = useState<SearchIndex | null>(null);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            const typing = event.target instanceof HTMLElement && (event.target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName));
            if ((event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey)) || (event.key === "/" && !typing)) {
                event.preventDefault();
                setOpen(true);
            }
        };
        addEventListener("keydown", onKey);
        return () => removeEventListener("keydown", onKey);
    }, []);

    // The glossary is fetched when the search is first opened, in the reader's language; without it protocols are still found
    useEffect(() => {
        if (!isOpen) return;
        let current = true;
        loadGlossary(lang).then(
            (result) => current && setTerms(result),
            () => undefined,
        );
        loadIndex().then(
            (result) => current && setIndex(result),
            () => undefined,
        );
        return () => {
            current = false;
        };
    }, [isOpen, lang]);

    const asked = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const protocols = CATALOG.filter((meta) => holds(wordsOf(meta, t).join(" ").toLocaleLowerCase(), asked));
    // Terms only once something is typed; the ones whose letters start with it come first
    const found = asked.length
        ? Object.entries(terms)
              .filter(([term, entry]) => holds(`${term} ${entry.full}`.toLocaleLowerCase(), asked))
              .sort(([a], [b]) => Number(b.toLocaleLowerCase().startsWith(asked[0]!)) - Number(a.toLocaleLowerCase().startsWith(asked[0]!)) || a.length - b.length || a.localeCompare(b))
              .slice(0, MOST)
        : [];
    // A frame's technical name ("STARTDT act", "C_IC_NA_1"): the lesson opens on the step that sends it
    const messages = asked.length ? (index?.messages ?? []).filter(([, , , name]) => holds(name.toLocaleLowerCase(), asked)).slice(0, MOST) : [];
    const go = (path: string) => {
        setOpen(false);
        setQuery("");
        navigate(path);
    };

    return (
        <CommandDialog open={isOpen} onOpenChange={(value) => (setOpen(value), value || setQuery(""))} title={t("search.label")} description={t("search.placeholder")} shouldFilter={false}>
            <CommandInput placeholder={t("search.placeholder")} value={query} onValueChange={setQuery} />
            <CommandList>
                <CommandEmpty>{t("search.empty")}</CommandEmpty>
                {found.length > 0 && (
                    <CommandGroup heading={t("glossary.title")}>
                        {found.map(([term, entry]) => (
                            <CommandItem key={term} value={`term ${term}`} onSelect={() => go(`/glossary?q=${encodeURIComponent(term)}`)} className="flex-col items-start gap-0.5">
                                <span>
                                    <span dir="ltr" className="font-mono font-bold text-primary">
                                        {term}
                                    </span>{" "}
                                    <span className="font-semibold">{entry.full}</span>
                                </span>
                                <span className="text-xs text-muted-foreground">{entry.plain}</span>
                            </CommandItem>
                        ))}
                    </CommandGroup>
                )}
                {GROUPS.filter((group) => protocols.some((meta) => meta.group === group)).map((group) => (
                    <CommandGroup key={group} heading={t(`group.${group}` as MessageKey)}>
                        {protocols
                            .filter((meta) => meta.group === group)
                            .map((meta) => (
                                <CommandItem key={meta.id} value={meta.id} onSelect={() => go(`/p/${meta.id}`)} className="flex-col items-start gap-0.5">
                                    <span className="font-semibold">{meta.name}</span>
                                    <span className="text-xs text-muted-foreground">{t(`lesson.${meta.id}.summary` as MessageKey)}</span>
                                </CommandItem>
                            ))}
                    </CommandGroup>
                ))}
                {messages.length > 0 && (
                    <CommandGroup heading={t("search.messages")}>
                        {messages.map(([lesson, step, steps, name]) => (
                            <CommandItem key={`${lesson} ${name}`} value={`message ${lesson} ${name}`} onSelect={() => go(`/p/${lesson}${step > 1 ? `?step=${step}` : ""}`)} className="flex-col items-start gap-0.5">
                                <span dir="ltr" className="font-mono font-semibold">
                                    {name}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    {metaOf(lesson)?.name} · {t("player.step", { n: step, total: steps })}
                                </span>
                            </CommandItem>
                        ))}
                    </CommandGroup>
                )}
            </CommandList>
        </CommandDialog>
    );
}
