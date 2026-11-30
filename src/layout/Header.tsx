import { BookA, Columns3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MessageKey } from "@/i18n/i18n";
import { useI18n } from "@/i18n/i18n";
import { LANGUAGES } from "@/i18n/languages";
import { useOffline } from "@/offline";
import { Link, usePath } from "@/router";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { GroupIcon, groupVars } from "./GroupIcon";
import { LanguageMenu } from "./LanguageMenu";
import { Logo } from "./Logo";
import { usePageTitle } from "./PageTitle";
import { SearchButton, SearchDialog } from "./Search";
import { ThemeSwitch } from "./ThemeSwitch";

export const REPOSITORY = "https://github.com/araminix/gridlingo";

/** GitHub's mark (lucide has no brand icons). */
function GithubMark() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
            <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
        </svg>
    );
}

export function Header({ search = true }: { search?: boolean }) {
    const { t } = useI18n();
    const title = usePageTitle();
    const path = usePath();
    return (
        <header className="sticky top-0 z-30 border-b bg-card/90 backdrop-blur supports-[backdrop-filter]:bg-card/75">
            <div className="flex h-12 items-center gap-2 px-3 sm:gap-3 sm:px-4">
                <Link to="/" className="flex shrink-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <Logo className="size-7" />
                    {/* The wordmark in the monospace face, lighter than the lesson title beside it; on a narrow phone the mark alone, so the row fits */}
                    <span className="font-mono text-[17px] font-medium tracking-tight max-[480px]:sr-only">
                        Grid<span className="text-primary">lingo</span>
                    </span>
                </Link>
                {/* The open lesson's name and group, on wider screens; phones keep them on the page */}
                {title && (
                    <div className="flex min-w-0 items-center gap-3 border-s ps-3 max-md:hidden" style={groupVars(title.group)}>
                        <h1 className="truncate text-xl font-bold tracking-tight">{title.name}</h1>
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-sm bg-[color-mix(in_oklab,var(--g)_12%,transparent)] py-0.5 ps-0.5 pe-2 text-[11px] font-semibold tracking-wider text-[var(--g)] uppercase max-lg:hidden">
                            <GroupIcon group={title.group} className="size-5" />
                            {t(`group.${title.group}` as MessageKey)}
                        </span>
                    </div>
                )}
                {/* The pages beside the library: a word on wide screens, an icon where the row is full (a lesson's title, a phone) */}
                <nav aria-label={t("nav.pages")} className="flex shrink-0 items-center gap-1">
                    <PageLink to="/compare" label={t("nav.compare")} current={path === "/compare"} compact={!!title}>
                        <Columns3 aria-hidden="true" />
                    </PageLink>
                    <PageLink to="/glossary" label={t("glossary.title")} current={path === "/glossary"} compact={!!title}>
                        <BookA aria-hidden="true" />
                    </PageLink>
                </nav>
                <div className="ms-auto flex items-center gap-2">
                    {search && <SearchButton />}
                    <LanguageMenu />
                    <ThemeSwitch />
                    <Button variant="outline" size="icon" className="size-9 max-[480px]:hidden" asChild>
                        <a href={REPOSITORY} aria-label={t("app.source")}>
                            <GithubMark />
                        </a>
                    </Button>
                </div>
            </div>
            <SearchDialog />
        </header>
    );
}

/** A link to one of the site's pages, in the header: marked while that page is open. */
function PageLink({ to, label, current, compact, children }: { to: string; label: string; current: boolean; compact: boolean; children: ReactNode }) {
    return (
        <Link
            to={to}
            aria-current={current ? "page" : undefined}
            title={label}
            className={cn(
                "flex h-9 items-center gap-1.5 rounded-md px-2 text-sm font-medium outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4 [&_svg]:shrink-0",
                current ? "bg-accent text-accent-foreground" : "text-muted-foreground",
            )}
        >
            {children}
            <span className={cn("max-sm:sr-only", compact && "xl:not-sr-only sr-only")}>{label}</span>
        </Link>
    );
}

export function Footer() {
    const { t, lang } = useI18n();
    const offline = useOffline(lang);
    return (
        <footer className="border-t">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm text-muted-foreground">
                <p>{t("footer.note")}</p>
                {offline && (
                    <p data-testid="offline" className="flex items-center gap-1.5">
                        <span aria-hidden="true" className="size-2 rounded-full bg-[var(--viz-ok)]" />
                        {t("offline.ready", { language: LANGUAGES.find((language) => language.code === offline)!.name })}
                    </p>
                )}
                <p>
                    <a href={REPOSITORY} className="font-medium text-foreground underline-offset-4 hover:underline">
                        {t("footer.source")}
                    </a>
                </p>
            </div>
        </footer>
    );
}
