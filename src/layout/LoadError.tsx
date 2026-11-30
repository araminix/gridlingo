import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/i18n";

/**
 * A page or a lesson that did not arrive: the connection dropped, or the site was published again while this tab was
 * open and the files it asks for are gone. Loading the page again fetches the current ones.
 */
export function LoadError() {
    const { t } = useI18n();
    return (
        <main id="main" className="grid min-h-[60vh] place-items-center px-4 py-8">
            <div role="alert" className="max-w-md space-y-3 text-center">
                <h1 className="text-2xl font-bold tracking-tight">{t("load.title")}</h1>
                <p className="text-muted-foreground">{t("load.text")}</p>
                <Button onClick={() => location.reload()}>{t("load.retry")}</Button>
            </div>
        </main>
    );
}

/** Shows LoadError in place of a page that failed to load or to draw, so the header and the way back stay on screen. */
export class LoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
    override state = { failed: false };
    static getDerivedStateFromError() {
        return { failed: true };
    }
    override render() {
        return this.state.failed ? <LoadError /> : this.props.children;
    }
}
