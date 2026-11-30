import { ArrowLeft, ArrowRight, Binary, CircleCheck, Columns3, GraduationCap, Lightbulb, ListTree } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useI18n, type MessageKey } from "@/i18n/i18n";
import { GroupIcon, groupVars } from "@/layout/GroupIcon";
import { LoadError } from "@/layout/LoadError";
import { useSetPageTitle } from "@/layout/PageTitle";
import { ProtocolNav } from "@/layout/ProtocolNav";
import { CATALOG, metaOf } from "@/lessons/catalog";
import { loadGlossary, type Glossary } from "@/glossary/glossary";
import { GlossaryProvider, Rich } from "@/glossary/Rich";
import { loadLesson, type Loaded } from "@/lessons/load";
import type { Frame, Meta } from "@/lessons/types";
import { wordsOf, type Words } from "@/lessons/words";
import { Encoder } from "@/playground/Encoder";
import { IrigFrame } from "@/playground/IrigFrame";
import { PilotDuty } from "@/playground/PilotDuty";
import { SampleFile } from "@/playground/SampleFile";
import { SclExplorer } from "@/playground/SclExplorer";
import { finish, remember, useDone } from "@/progress";
import { cn } from "@/lib/utils";
import { Link, useSearch } from "@/router";
import { usePersisted } from "@/settings";
import { ByteInspector, CopyHex, frameSize } from "@/viz/ByteInspector";
import { DeviceState } from "@/viz/DeviceState";
import { FrameList } from "@/viz/FrameList";
import { NameAnatomy } from "@/viz/NameAnatomy";
import { SequenceDiagram } from "@/viz/SequenceDiagram";
import { SingleLine } from "@/viz/SingleLine";
import { SiteScene, TRAVEL_MS, useReducedMotion } from "@/viz/SiteScene";
import { StepCaption, StepControls, StepStrip } from "@/viz/StepPlayer";
import { TimingChart } from "@/viz/TimingChart";
import { COMPARED, compareFrom } from "./compared";
import { NotFound } from "./NotFound";

/** With less motion, playing moves on a step at a time. */
const PLAY_EVERY_MS = 2600;
/** With motion, a step's frames go out one after another, this far apart. */
const FRAME_MS = TRAVEL_MS + 350;
/** The time to read a step once its last frame has arrived, before playing moves on. */
const READ_MS = 2200;

export function LessonPage({ id }: { id: string }) {
    const { lang, t } = useI18n();
    const meta = metaOf(id);
    // What was loaded, and for which lesson: while the next lesson is on its way, the one before is not shown under its
    // name. "failed" when it did not arrive.
    const [state, setState] = useState<{ id: string; result: Loaded | null | "failed" } | undefined>(undefined);
    const [glossary, setGlossary] = useState<Glossary>({});

    useEffect(() => {
        let current = true;
        loadLesson(id, lang).then(
            (result) => current && setState({ id, result }),
            // A lesson already on screen stays (its texts in the language before) when only the new language failed
            () => current && setState((before) => (before?.id === id && before.result && before.result !== "failed" ? before : { id, result: "failed" })),
        );
        // Without the glossary the lesson still reads; its terms are just not explained
        loadGlossary(lang).then(
            (result) => current && setGlossary(result),
            () => undefined,
        );
        return () => {
            current = false;
        };
    }, [id, lang]);

    useEffect(() => {
        if (meta) document.title = `${meta.name} · Gridlingo`;
        return () => {
            document.title = "Gridlingo";
        };
    }, [meta]);

    const loaded = state?.id === id ? state.result : undefined;
    if (!meta || loaded === null) return <NotFound />;
    if (loaded === "failed") return <LoadError />;
    if (!loaded) return <main id="main" className="min-h-[60vh]" aria-busy="true" aria-label={t("lesson.loading")} />;
    return (
        <GlossaryProvider glossary={glossary}>
            <Workspace key={id} meta={meta} loaded={loaded} />
        </GlossaryProvider>
    );
}

function Section({ title, hint, children, action, testId }: { title: string; hint?: string | undefined; children: ReactNode; action?: ReactNode; testId?: string }) {
    return (
        <Card className="gap-0 overflow-hidden py-0" data-testid={testId}>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b px-3 py-2.5 [.border-b]:pb-2.5">
                <div className="space-y-1">
                    <h2 className="text-base leading-none font-semibold">{title}</h2>
                    {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
                </div>
                {action}
            </CardHeader>
            <CardContent className="p-0">{children}</CardContent>
        </Card>
    );
}

// Wide screens have a right-hand column: the introduction goes at its top; on narrower ones it follows the diagram.
// It is mounted in one place only, so its text is never on the page twice.
const wideQuery = () => (typeof matchMedia === "function" ? matchMedia("(min-width: 80rem)") : null);
const subscribeWide = (onChange: () => void) => {
    const query = wideQuery();
    query?.addEventListener("change", onChange);
    return () => query?.removeEventListener("change", onChange);
};
const useWide = () => useSyncExternalStore(subscribeWide, () => wideQuery()?.matches ?? false, () => false);

/** The step an address asks for (?step=3 is the third), as an index; the first when it names none. */
function stepInAddress(steps: number) {
    const asked = Number(new URLSearchParams(location.search).get("step"));
    return Number.isInteger(asked) ? Math.max(0, Math.min(steps - 1, asked - 1)) : 0;
}

/** How the lesson is introduced: in the trade's words, or in plain ones. */
type Level = "technical" | "plain";
const isLevel = (value: unknown): value is Level => value === "technical" || value === "plain";

/** How fast a lesson plays: half speed gives twice the time to read, double is for a second look. */
const SPEEDS = [0.5, 1, 2] as const;
type Speed = (typeof SPEEDS)[number];
const isSpeed = (value: unknown): value is Speed => SPEEDS.includes(value as Speed);

/** How the scenario is drawn: the site, the sequence, or (where a lesson has one) the single-line diagram. */
type View = "site" | "sequence" | "singleLine";
const isView = (value: unknown): value is View => value === "site" || value === "sequence" || value === "singleLine";

function Workspace({ meta, loaded }: { meta: Meta; loaded: Loaded }) {
    const { t, dir } = useI18n();
    const { lesson } = loaded;
    const words = useMemo(() => wordsOf(loaded.text, loaded.english), [loaded]);
    // A link can open the lesson on a step, and a reload keeps the reader's place
    const [current, setCurrent] = useState(() => stepInAddress(lesson.steps.length));
    // How many of the step's frames have gone out so far, less one
    const [cue, setCue] = useState(0);
    const [chosen, setChosen] = useState<string | undefined>(undefined);
    const [playing, setPlaying] = useState(false);
    const [navOpen, setNavOpen] = useState(false);
    // "Test yourself": the bytes' names are hidden until picked; it stays on from frame to frame
    const [quiz, setQuiz] = useState(false);
    const [level, setLevel] = usePersisted<Level>("gridlingo.level", "technical", isLevel);
    // The view the reader chose is kept for the next lesson; one without a single-line diagram shows the site instead
    const [chosenView, setView] = usePersisted<View>("gridlingo.view", "site", isView);
    const view = chosenView === "singleLine" && !lesson.singleLine ? "site" : chosenView;
    // Every wait of the player and the frames' travel are divided by the speed the reader chose
    const [speed, setSpeed] = usePersisted<Speed>("gridlingo.speed", 1, isSpeed);
    const [travelMs, frameMs, readMs, everyMs] = [TRAVEL_MS / speed, FRAME_MS / speed, READ_MS / speed, PLAY_EVERY_MS / speed];
    const wide = useWide();
    const reduced = useReducedMotion();
    useSetPageTitle(meta.name, meta.group);
    const last = lesson.steps.length - 1;

    const stepIndex = useCallback((frame: Frame) => lesson.steps.findIndex((step) => step.id === frame.step), [lesson]);
    // The step's frames join the list as they go out; all at once for readers who ask for less motion
    const stepAll = lesson.frames.filter((frame) => stepIndex(frame) === current);
    const sent = reduced ? stepAll.length : Math.min(cue + 1, stepAll.length);
    const stepFrames = stepAll.slice(0, sent);
    const shownFrames = [...lesson.frames.filter((frame) => stepIndex(frame) < current), ...stepFrames];
    const selected = shownFrames.find((frame) => frame.id === chosen) ?? stepFrames.at(-1) ?? shownFrames.at(-1);

    const go = useCallback(
        (index: number) => {
            const next = Math.max(0, Math.min(last, index));
            setCurrent(next);
            setCue(0);
            setChosen(undefined);
            // The step is kept in the address (the first one needs none), without a new entry in the history: Back
            // leaves the lesson, it does not walk its steps backwards
            const address = new URL(location.href);
            if (next) address.searchParams.set("step", String(next + 1));
            else address.searchParams.delete("step");
            history.replaceState(history.state, "", address);
        },
        [last],
    );

    // The search can send the reader to another step of the lesson already open: the address changes, and the step follows
    const address = useSearch();
    useEffect(() => {
        const asked = stepInAddress(last + 1);
        if (asked !== current) go(asked);
        // Only when the address changes: moving through the lesson rewrites the address itself
        // oxlint-disable-next-line react-hooks/exhaustive-deps
    }, [address]);

    // A lesson is finished once its last step is on screen, however the reader got there; the library offers to continue
    // at the step shown last
    useEffect(() => {
        if (current === last) finish(meta.id);
        remember({ id: meta.id, step: current + 1, steps: last + 1 });
    }, [current, last, meta.id]);

    // The next frame of the step goes out once the one before has arrived
    useEffect(() => {
        if (reduced || sent >= stepAll.length) return;
        const timer = setTimeout(() => setCue(sent), frameMs);
        return () => clearTimeout(timer);
    }, [reduced, sent, stepAll.length, frameMs]);

    // Playing moves on once the step's last frame has arrived and there was time to read it; it stops after the last step
    useEffect(() => {
        if (!playing || sent < stepAll.length) return;
        if (current >= last) {
            const timer = setTimeout(() => setPlaying(false), reduced ? 0 : travelMs);
            return () => clearTimeout(timer);
        }
        const timer = setTimeout(() => go(current + 1), reduced ? everyMs : travelMs + readMs);
        return () => clearTimeout(timer);
    }, [playing, sent, stepAll.length, current, last, go, reduced, travelMs, readMs, everyMs]);

    // While playing, the current step's button fills up until the next step: how far it is, and how long is left
    const stepMs = reduced ? everyMs : (stepAll.length - 1) * frameMs + travelMs + (current >= last ? 0 : readMs);
    const doneMs = reduced ? 0 : (sent - 1) * frameMs;
    const progress = playing ? { key: `${current} ${speed}`, from: doneMs / stepMs, ms: stepMs - doneMs } : undefined;

    const togglePlay = useCallback(() => {
        if (playing) return setPlaying(false);
        if (current >= last) go(0);
        setPlaying(true);
    }, [playing, current, last, go]);

    // The arrow keys move between steps (mirrored in right-to-left languages), Home and End go to the first and the last
    // one, and Space plays or pauses, unless a field or a menu has the focus
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement | null;
            if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || (target && (target.isContentEditable || target.closest("input, textarea, select, [role=listbox], [role=menu], [role=dialog], [role=tablist]")))) return;
            const forward = dir === "rtl" ? "ArrowLeft" : "ArrowRight";
            const back = dir === "rtl" ? "ArrowRight" : "ArrowLeft";
            if (event.key === " ") {
                // On a button, a link or a term, Space presses that; held down, it would flicker between play and pause
                if (event.repeat || target?.closest("button, a, summary, [role=button]")) return;
                event.preventDefault();
                return togglePlay();
            }
            const to = event.key === forward ? current + 1 : event.key === back ? current - 1 : event.key === "Home" ? 0 : event.key === "End" ? last : null;
            if (to === null) return;
            // A view that scrolls sideways and has the focus keeps the keys for scrolling
            const region = target?.closest<HTMLElement>("[role=region]");
            if (region && region.scrollWidth > region.clientWidth) return;
            event.preventDefault();
            setPlaying(false);
            go(to);
        };
        addEventListener("keydown", onKey);
        return () => removeEventListener("keydown", onKey);
    }, [current, dir, go, last, togglePlay]);

    const wire = selected && `${selected.name} · ${words.device(selected.from)} → ${(typeof selected.to === "string" ? [selected.to] : selected.to).map((to) => words.device(to)).join(", ")}`;
    const facts = <Facts meta={meta} words={words} keys={lesson.facts} />;
    // What the protocol is for, in the trade's words or in plain ones, as the reader picks
    const intro = (
        <Card className="gap-0 overflow-hidden py-0">
            <Tabs value={level} onValueChange={(value) => isLevel(value) && setLevel(value)} className="gap-0">
                <div className="border-b px-3 py-2">
                    <TabsList className="w-full">
                        <TabsTrigger value="technical">
                            <Binary aria-hidden="true" />
                            {t("lesson.technical")}
                        </TabsTrigger>
                        <TabsTrigger value="plain">
                            <Lightbulb aria-hidden="true" className="text-gold-foreground" />
                            {t("lesson.plain")}
                        </TabsTrigger>
                    </TabsList>
                </div>
                <TabsContent value="technical" className="p-3">
                    <p className="text-[15px]">
                        <Rich text={words.intro} />
                    </p>
                </TabsContent>
                <TabsContent value="plain" className="flex gap-2.5 bg-gold-soft p-3">
                    <Lightbulb className="mt-0.5 size-5 shrink-0 text-gold-foreground" aria-hidden="true" />
                    <p className="text-[15px]">
                        <Rich text={words.plain} />
                    </p>
                </TabsContent>
            </Tabs>
        </Card>
    );

    const devices = lesson.points && (
        <Section title={t("points.title")} hint={t("points.hint")}>
            <div className="px-3 py-1.5">
                <DeviceState points={lesson.points} steps={lesson.steps} current={current} words={words} />
            </div>
        </Section>
    );

    return (
        // The full width of the screen: the protocol list and the right-hand column grow with it, within bounds; the
        // middle takes the rest. Narrow gaps between the panels.
        <div className="grid gap-2 px-2 py-2 sm:px-3 lg:grid-cols-[clamp(13rem,14vw,17rem)_minmax(0,1fr)] xl:grid-cols-[clamp(13rem,14vw,17rem)_minmax(0,1fr)_clamp(20rem,22vw,28rem)]">
            <aside className="hidden lg:block">
                <div className="sticky top-14 max-h-[calc(100vh-4rem)] overflow-y-auto pe-1 pb-4">
                    <ProtocolNav current={meta.id} />
                </div>
            </aside>

            <main id="main" className="min-w-0 space-y-2">
                <header className="flex flex-wrap items-center gap-x-3 gap-y-2 lg:hidden">
                    <Sheet open={navOpen} onOpenChange={setNavOpen}>
                        <SheetTrigger asChild>
                            <Button variant="outline" size="sm" className="h-9 lg:hidden">
                                <ListTree />
                                {t("nav.all")}
                            </Button>
                        </SheetTrigger>
                        {/* The sheet itself takes the focus, not the filter field: that would bring up a phone's keyboard over the list */}
                        <SheetContent
                            side={dir === "rtl" ? "right" : "left"}
                            className="w-80 overflow-y-auto p-4"
                            onOpenAutoFocus={(event) => {
                                event.preventDefault();
                                (event.currentTarget as HTMLElement).focus();
                            }}
                        >
                            <SheetHeader className="p-0">
                                <SheetTitle>{t("nav.protocols")}</SheetTitle>
                                <SheetDescription className="sr-only">{t("nav.all")}</SheetDescription>
                            </SheetHeader>
                            <ProtocolNav current={meta.id} onPick={() => setNavOpen(false)} />
                        </SheetContent>
                    </Sheet>
                    <h1 className="text-2xl font-bold tracking-tight md:hidden">{meta.name}</h1>
                    <span
                        style={groupVars(meta.group)}
                        className="inline-flex items-center gap-2 rounded-sm bg-[color-mix(in_oklab,var(--g)_12%,transparent)] py-1 ps-1 pe-3 text-xs font-semibold tracking-wider text-[var(--g)] uppercase md:hidden"
                    >
                        <GroupIcon group={meta.group} className="size-6" />
                        {t(`group.${meta.group}` as MessageKey)}
                    </span>
                </header>

                <Card className="gap-0 overflow-hidden py-0" data-testid="stage">
                    <Tabs value={view} onValueChange={(value) => isView(value) && setView(value)} className="gap-0">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
                            <TabsList>
                                <TabsTrigger value="site">{t("view.site")}</TabsTrigger>
                                <TabsTrigger value="sequence">{t("view.sequence")}</TabsTrigger>
                                {lesson.singleLine && <TabsTrigger value="singleLine">{t("view.singleLine")}</TabsTrigger>}
                            </TabsList>
                            <div className="flex items-center gap-3">
                                <span className="text-xs text-muted-foreground max-lg:hidden">{t("player.keys")}</span>
                                <StepControls current={current} last={last} playing={playing} onGo={(index) => (setPlaying(false), go(index))} onPlay={togglePlay} speeds={SPEEDS} speed={speed} onSpeed={(value) => isSpeed(value) && setSpeed(value)} />
                            </div>
                        </div>
                        <div className="border-b px-3 py-2">
                            <StepStrip steps={lesson.steps} current={current} onGo={(index) => (setPlaying(false), go(index))} words={words} progress={progress} />
                        </div>
                        {current === last && <NextLesson id={meta.id} />}
                        <div className="border-b px-3 py-2.5">
                            <StepCaption steps={lesson.steps} current={current} wire={wire} words={words} />
                        </div>
                        <TabsContent value="site" className="bg-[var(--viz-ground)]">
                            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t("view.site")}>
                                <div className="min-w-[520px] px-2 pt-2">
                                    <SiteScene scene={lesson.scene} frame={selected} words={words} travelMs={travelMs} />
                                </div>
                            </div>
                        </TabsContent>
                        <TabsContent value="sequence" data-scroll="" className="max-h-[32rem] overflow-y-auto bg-[var(--viz-ground)]">
                            <SequenceDiagram actors={lesson.actors} frames={shownFrames} selected={selected?.id} onSelect={setChosen} words={words} />
                        </TabsContent>
                        {lesson.singleLine && (
                            <TabsContent value="singleLine" className="bg-[var(--viz-ground)] p-2">
                                <SingleLine diagram={lesson.singleLine} steps={lesson.steps} current={current} words={words} />
                            </TabsContent>
                        )}
                    </Tabs>
                </Card>

                {!wide && intro}
                <div className="xl:hidden">{devices}</div>

                <Section title={t("frames.title")} hint={t("frames.hint")}>
                    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t("frames.title")}>
                        <FrameList frames={shownFrames} selected={selected?.id} onSelect={setChosen} words={words} />
                    </div>
                </Section>

                {selected && (
                    <Section
                        title={selected.fields?.length && selected.size !== 0 ? `${t("bytes.title")} · ${selected.name}` : selected.name}
                        hint={selected.fields?.length && selected.size !== 0 ? t("bytes.hint") : undefined}
                        testId="frame"
                        action={
                            <div className="flex flex-wrap items-center gap-2">
                                {frameSize(selected) > 0 && <span className="font-mono text-xs text-muted-foreground">{t("frames.bytes", { count: frameSize(selected) })}</span>}
                                <CopyHex key={selected.id} frame={selected} />
                                {!!selected.fields?.length && (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        aria-pressed={quiz}
                                        onClick={() => setQuiz(!quiz)}
                                        className={cn("h-7 gap-1.5 px-2 text-xs", quiz && "border-gold bg-gold-soft text-gold-foreground hover:bg-gold-soft hover:text-gold-foreground")}
                                    >
                                        <GraduationCap aria-hidden="true" />
                                        {t("bytes.quiz")}
                                    </Button>
                                )}
                            </div>
                        }
                    >
                        <div className="p-3">
                            <ByteInspector key={`${selected.id} ${quiz}`} frame={selected} words={words} quiz={quiz} />
                        </div>
                    </Section>
                )}

                {lesson.timing && (
                    <Section title={words.timing("title")}>
                        <div className="space-y-2 p-3">
                            <TimingChart timing={lesson.timing} words={words} />
                            <p className="text-sm text-muted-foreground">
                                <Rich text={words.timing("note")} />
                            </p>
                        </div>
                    </Section>
                )}

                {lesson.anatomy && (
                    <Section title={t("anatomy.title")} hint={t("anatomy.hint")}>
                        <div className="space-y-4 p-3">
                            {lesson.anatomy.map((anatomy) => (
                                <NameAnatomy key={anatomy.id} anatomy={anatomy} words={words} />
                            ))}
                        </div>
                    </Section>
                )}

                {lesson.playground && (
                    <Section title={t("playground.title")} hint={t("playground.hint")}>
                        <div className="space-y-6 p-3">
                            {lesson.playground.map((item, i) =>
                                item.kind === "encoder" ? (
                                    <Encoder key={i} type={item.type} order={item.order} value={item.value} intro={words.playground(item.intro ?? "encoder")} />
                                ) : item.kind === "pwm" ? (
                                    <PilotDuty key={i} duty={item.duty} intro={words.playground(item.intro ?? "pwm")} />
                                ) : item.kind === "irig" ? (
                                    <IrigFrame key={i} intro={words.playground(item.intro ?? "irig")} />
                                ) : item.kind === "scl" ? (
                                    <SclExplorer key={i} sample={item.sample} file={item.file} intro={words.playground(item.intro ?? "scl")} />
                                ) : (
                                    <SampleFile key={i} name={item.sample} file={item.file} notes={item.notes} intro={words.playground(item.intro ?? "file")} noteText={words.playground} />
                                ),
                            )}
                        </div>
                    </Section>
                )}

                <div className="space-y-2 xl:hidden">
                    {facts}
                    <Tips words={words} />
                    <CompareLink id={meta.id} />
                    <Related ids={lesson.related ?? []} />
                </div>
            </main>

            <aside className="hidden space-y-2 xl:block">
                {wide && intro}
                {facts}
                {devices}
                <Tips words={words} />
                <CompareLink id={meta.id} />
                <Related ids={lesson.related ?? []} />
            </aside>
        </div>
    );
}

/** At a lesson's last step: that it is finished, and the way on to the next lesson in the library's order (and back). */
function NextLesson({ id }: { id: string }) {
    const { t } = useI18n();
    const done = useDone();
    const at = CATALOG.findIndex((meta) => meta.id === id);
    const [previous, next] = [CATALOG[at - 1], CATALOG[at + 1]];
    return (
        <div data-testid="next-lesson" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b bg-gold-soft px-3 py-2.5">
            <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-gold-foreground">
                    <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
                    {t("lesson.finished", { done: done.filter((item) => metaOf(item)).length, total: CATALOG.length })}
                </p>
                {next && (
                    <p className="text-sm">
                        <span className="font-semibold">{t("lesson.next", { name: next.name })}</span> <span className="text-muted-foreground">· {t(`lesson.${next.id}.summary` as MessageKey)}</span>
                    </p>
                )}
            </div>
            <div className="flex flex-wrap gap-2">
                {previous && (
                    <Button asChild variant="outline" className="h-9 bg-card">
                        <Link to={`/p/${previous.id}`}>
                            <ArrowLeft className="rtl:rotate-180" aria-hidden="true" />
                            {t("lesson.previous", { name: previous.name })}
                        </Link>
                    </Button>
                )}
                {next && (
                    <Button asChild className="h-9">
                        <Link to={`/p/${next.id}`}>
                            {t("lesson.nextButton")}
                            <ArrowRight className="rtl:rotate-180" aria-hidden="true" />
                        </Link>
                    </Button>
                )}
            </div>
        </div>
    );
}

function Facts({ meta, words, keys }: { meta: Meta; words: Words; keys: readonly string[] }) {
    const { t } = useI18n();
    return (
        <Card className="gap-0 py-0">
            <CardContent className="p-3">
                <dl className="grid grid-cols-[minmax(6rem,auto)_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
                    {keys.map((key) => {
                        const value = words.fact(key as never);
                        return value ? (
                            <div key={key} className="contents">
                                <dt className="text-muted-foreground">{t(`fact.${key}` as MessageKey)}</dt>
                                <dd>{value}</dd>
                            </div>
                        ) : null;
                    })}
                    <dt className="text-muted-foreground">{t("fact.wire")}</dt>
                    <dd dir="ltr" className="text-left font-mono text-[13px] rtl:text-right">
                        {meta.wire}
                    </dd>
                </dl>
            </CardContent>
        </Card>
    );
}

function Tips({ words }: { words: Words }) {
    const { t } = useI18n();
    if (!words.tips.length) return null;
    return (
        <Card className="gap-0 py-0">
            <CardHeader className="px-3 pt-3 pb-1.5">
                <h2 className="text-base leading-none font-semibold">{t("tips.title")}</h2>
            </CardHeader>
            <CardContent className="px-3 pb-3">
                <ul className="list-disc space-y-1.5 ps-5 text-sm">
                    {words.tips.map((tip) => (
                        <li key={tip}>
                            <Rich text={tip} />
                        </li>
                    ))}
                </ul>
            </CardContent>
        </Card>
    );
}

/** For a protocol on the comparison page: the same trip told by the others. */
function CompareLink({ id }: { id: string }) {
    const { t } = useI18n();
    if (!COMPARED.includes(id)) return null;
    return (
        <Link to={compareFrom(id)} className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2.5 text-sm font-medium text-primary hover:border-primary">
            <Columns3 className="size-4 shrink-0" aria-hidden="true" />
            {t("compare.link")}
        </Link>
    );
}

function Related({ ids }: { ids: readonly string[] }) {
    const { t } = useI18n();
    const metas = ids.flatMap((id) => metaOf(id) ?? []);
    if (!metas.length) return null;
    return (
        <Card className="gap-0 py-0">
            <CardHeader className="px-3 pt-3 pb-1.5">
                <h2 className="text-base leading-none font-semibold">{t("related.title")}</h2>
            </CardHeader>
            <CardContent className="px-3 pb-3">
                <ul className="space-y-1.5 text-sm">
                    {metas.map((meta) => (
                        <li key={meta.id}>
                            <Link to={`/p/${meta.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
                                {meta.name}
                            </Link>
                            <span className="block text-muted-foreground">{t(`lesson.${meta.id}.summary` as MessageKey)}</span>
                        </li>
                    ))}
                </ul>
            </CardContent>
        </Card>
    );
}
