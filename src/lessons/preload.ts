import { loadGlossary } from "@/glossary/glossary";
import { isLanguage } from "@/i18n/languages";
import { loadLesson } from "./load";

const asked = new Set<string>();

/**
 * Fetches what a page of the site needs before it is opened (the pointer is on its link, or the link has the focus), so
 * that it opens at once: the page's code, and for a lesson its data, its texts and the glossary in the reader's
 * language. Once per page and language; nothing for readers who asked their browser to save data. A failure is not an
 * error here: opening the page tries again, and says so if it fails.
 */
export function preload(path: string) {
    const lang = document.documentElement.lang;
    const key = `${lang} ${path}`;
    if (asked.has(key) || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    asked.add(key);
    const quiet = () => undefined;
    const lesson = /^\/p\/([a-z0-9-]+)$/.exec(path)?.[1];
    if (lesson && isLanguage(lang)) {
        import("@/pages/Lesson").catch(quiet);
        loadLesson(lesson, lang).catch(quiet);
        loadGlossary(lang).catch(quiet);
    } else if (path.split("?")[0] === "/compare") {
        import("@/pages/Compare").catch(quiet);
    } else if (path.split("?")[0] === "/glossary" && isLanguage(lang)) {
        import("@/pages/Glossary").catch(quiet);
        loadGlossary(lang).catch(quiet);
    }
}
