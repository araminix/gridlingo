import { useEffect, useState } from "react";
import type { LanguageCode } from "./i18n/languages";

/** The files of the built site, by what needs them: written by the build as offline.json (vite.config.ts). */
interface OfflineFiles {
    /** What every reader needs: the pages' code, the lessons' data, the English texts (the fallback), the fonts. */
    shell: string[];
    /** Each other language's texts. */
    langs: Record<string, string[]>;
}

/**
 * Keeps the site in the browser, in the reader's language, so that it opens with no connection (public/sw.js does the
 * keeping). Returns the language that is ready offline, or null while it is not: no service workers in this browser, the
 * site not built (while developing), the reader asked to save data, or the files not all here yet.
 */
export function useOffline(lang: LanguageCode): LanguageCode | null {
    const [ready, setReady] = useState<LanguageCode | null>(null);

    useEffect(() => {
        if (!import.meta.env.PROD || !("serviceWorker" in navigator) || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
        let current = true;
        const onMessage = (event: MessageEvent) => {
            const { type, complete, lang: kept } = (event.data ?? {}) as { type?: string; complete?: boolean; lang?: LanguageCode };
            if (current && type === "kept" && kept === lang) setReady(complete ? lang : null);
        };
        navigator.serviceWorker.addEventListener("message", onMessage);
        // After the page has settled: keeping a few megabytes must not slow the first lesson down
        const timer = setTimeout(async () => {
            try {
                const base = import.meta.env.BASE_URL;
                await navigator.serviceWorker.register(`${base}sw.js`, { scope: base });
                const registration = await navigator.serviceWorker.ready;
                const files = (await (await fetch(`${base}offline.json`, { cache: "no-cache" })).json()) as OfflineFiles;
                if (!current) return;
                const all = ["./", ...files.shell, ...Object.values(files.langs).flat()];
                registration.active?.postMessage({ type: "keep", lang, files: ["./", ...files.shell, ...(files.langs[lang] ?? [])], all });
            } catch {
                // No connection, or the browser refused: the site works as before, online only
            }
        }, 2500);
        return () => {
            current = false;
            clearTimeout(timer);
            navigator.serviceWorker.removeEventListener("message", onMessage);
        };
    }, [lang]);

    return ready === lang ? ready : null;
}
