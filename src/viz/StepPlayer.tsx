import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/i18n";
import type { Step } from "@/lessons/types";
import type { Words } from "@/lessons/words";
import { Rich } from "@/glossary/Rich";
import { cn } from "@/lib/utils";

/** While playing: how far the current step is (0 to 1) and how many milliseconds are left of it. */
export type Progress = { key: string; from: number; ms: number };

/** A bar along the bottom of the current step that fills until playing moves on; it keeps the timing it started with. */
function ProgressBar({ from, ms }: Omit<Progress, "key">) {
    const [start] = useState(() => ({ from, ms }));
    return <span aria-hidden="true" data-progress="" className="step-progress absolute inset-x-0 bottom-0 h-1 bg-primary-foreground/80" style={{ "--from": start.from, animationDuration: `${start.ms}ms` } as CSSProperties} />;
}

/** The steps of a lesson as a row of buttons; while playing, the current one shows how long until the next. */
export function StepStrip({ steps, current, onGo, words, progress }: { steps: readonly Step[]; current: number; onGo: (index: number) => void; words: Words; progress?: Progress | undefined }) {
    const { number } = useI18n();
    return (
        <ol className="grid grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-2">
            {steps.map((step, index) => (
                <li key={step.id}>
                    <button
                        type="button"
                        onClick={() => onGo(index)}
                        aria-current={index === current ? "step" : undefined}
                        className={cn(
                            "relative flex h-full min-h-12 w-full items-center gap-2 overflow-hidden rounded-lg border px-3 py-1.5 text-start text-[13px] leading-tight font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            index === current
                                ? "border-primary bg-primary text-primary-foreground"
                                : index < current
                                  ? "border-primary/50 bg-accent text-accent-foreground"
                                  : "bg-card text-muted-foreground hover:bg-muted",
                        )}
                    >
                        <span className="font-mono text-xs">{number(index + 1)}</span>
                        <span>{words.step(step.id).title}</span>
                        {progress && index === current && <ProgressBar key={progress.key} from={progress.from} ms={progress.ms} />}
                    </button>
                </li>
            ))}
        </ol>
    );
}

/** What happens in this step, in words, and what goes on the wire. */
export function StepCaption({ steps, current, wire, words }: { steps: readonly Step[]; current: number; wire: string | undefined; words: Words }) {
    const { t } = useI18n();
    const step = steps[current]!;
    return (
        <div aria-live="polite">
            <p className="text-xs font-semibold text-primary">
                {t("player.step", { n: current + 1, total: steps.length })} · {words.step(step.id).title}
            </p>
            <p className="mt-0.5 text-[15px]">
                <Rich text={words.step(step.id).text} />
            </p>
            {wire && (
                <p className="mt-1 text-xs text-muted-foreground">
                    {t("player.wire")}{" "}
                    <span dir="ltr" className="font-mono text-foreground">
                        {wire}
                    </span>
                </p>
            )}
        </div>
    );
}

/** The buttons to move through the lesson: how fast it plays, back, play or pause, next, and back to the start. */
export function StepControls({
    current,
    last,
    playing,
    onGo,
    onPlay,
    speeds,
    speed,
    onSpeed,
}: {
    current: number;
    last: number;
    playing: boolean;
    onGo: (index: number) => void;
    onPlay: () => void;
    speeds: readonly number[];
    speed: number;
    onSpeed: (speed: number) => void;
}) {
    const { t } = useI18n();
    return (
        <div className="flex flex-wrap justify-end gap-2">
            {/* Written as on every player (0.5×), in Latin digits and left to right in each language */}
            <div role="group" aria-label={t("player.speed")} dir="ltr" className="flex h-10 overflow-hidden rounded-md border max-sm:order-last">
                {speeds.map((item) => (
                    <button
                        key={item}
                        type="button"
                        aria-pressed={item === speed}
                        onClick={() => onSpeed(item)}
                        className={cn(
                            "px-2 font-mono text-xs outline-none focus-visible:bg-accent focus-visible:underline [&:not(:first-child)]:border-s",
                            item === speed ? "bg-accent font-bold text-accent-foreground" : "bg-card text-muted-foreground hover:bg-muted",
                        )}
                    >
                        <bdi dir="ltr">{item}×</bdi>
                    </button>
                ))}
            </div>
            <Button variant="outline" size="icon" className="size-10" onClick={() => onGo(current - 1)} disabled={current === 0} aria-label={t("player.back")}>
                <ChevronLeft className="rtl:rotate-180" />
            </Button>
            <Button className="h-10 min-w-28 px-4" onClick={onPlay} aria-keyshortcuts="Space">
                {playing ? <Pause /> : <Play />}
                {playing ? t("player.pause") : t("player.play")}
            </Button>
            <Button variant="outline" size="icon" className="size-10" onClick={() => onGo(current + 1)} disabled={current === last} aria-label={t("player.next")}>
                <ChevronRight className="rtl:rotate-180" />
            </Button>
            <Button variant="outline" size="icon" className="size-10" onClick={() => onGo(0)} aria-label={t("player.reset")}>
                <RotateCcw />
            </Button>
        </div>
    );
}
