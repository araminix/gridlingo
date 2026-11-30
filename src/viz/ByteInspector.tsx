import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Field, FieldRole, Frame } from "@/lessons/types";
import type { Words } from "@/lessons/words";
import { useI18n } from "@/i18n/i18n";
import { Rich } from "@/glossary/Rich";
import { cn } from "@/lib/utils";

export const ROLES: readonly FieldRole[] = ["frame", "control", "type", "size", "cause", "address", "value", "quality", "time", "security"];

/** The background of a field of this role (a CSS colour token of the theme). */
export const roleColor = (role: FieldRole) => `var(--field-${role})`;

/** The number of bytes in a run of hex pairs ("68 04 07"), or 0 when it is not hex. */
export const byteCount = (hex: string) => (/^([0-9A-F]{2})( [0-9A-F]{2})*$/.test(hex) ? hex.split(" ").length : 0);

export const sizeOf = (fields: readonly Field[]) => fields.reduce((sum, [hex]) => sum + byteCount(hex), 0);

/** A frame's size on the wire: as given, when its fields show only part of it, or the bytes of its fields. */
export const frameSize = (frame: Frame) => frame.size ?? sizeOf(frame.fields ?? []);

/** A frame's bytes as one run of hex pairs ("68 04 07 00 00 00"), as hex editors and packet tools take them; "" when it has none. */
export const hexOf = (frame: Frame) => (frame.size === 0 ? "" : (frame.fields ?? []).flatMap(([hex]) => (byteCount(hex) ? [hex] : [])).join(" "));

/** Puts a text on the clipboard; false when the browser will not (an old one, or a page not served over HTTPS). */
async function copy(text: string) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        return false;
    }
}

/** A button that copies the frame's bytes as hex, and says so for a moment; nothing for a frame told in words only. */
export function CopyHex({ frame }: { frame: Frame }) {
    const { t } = useI18n();
    const [copied, setCopied] = useState(false);
    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), 1600);
        return () => clearTimeout(timer);
    }, [copied]);
    const hex = hexOf(frame);
    if (!hex) return null;
    return (
        <Button variant="outline" size="sm" className="h-7 gap-1.5 px-2 text-xs" onClick={async () => setCopied(await copy(hex))}>
            {copied ? <Check className="text-[var(--viz-ok)]" aria-hidden="true" /> : <Copy aria-hidden="true" />}
            <span aria-live="polite">{copied ? t("bytes.copied") : t("bytes.copy")}</span>
        </Button>
    );
}

/**
 * The bytes of a frame, coloured by what they carry, and what each run means. Hovering a run lights its meaning; a tap,
 * a click or the keyboard keeps it lit (a touch screen has no hover), until it is picked again. With `quiz`, the names
 * and meanings are hidden until the reader picks a run: guess first, then check. The colours stay, as a hint.
 */
export function ByteInspector({ frame, words, quiz = false }: { frame: Frame; words: Words; quiz?: boolean }) {
    const { t } = useI18n();
    const [hovered, setHovered] = useState<number | null>(null);
    const [pinned, setPinned] = useState<number | null>(null);
    const lit = hovered ?? pinned;
    const [shown, setShown] = useState<ReadonlySet<number>>(new Set());
    const known = (i: number) => !quiz || shown.has(i);
    const pin = (i: number) => {
        // The first pick of a hidden run shows it, and keeps it lit
        if (!known(i)) return (setShown(new Set([...shown, i])), setPinned(i));
        setPinned(pinned === i ? null : i);
    };
    const fields = frame.fields ?? [];

    if (!fields.length) {
        const note = words.note(frame.id);
        return (
            <div className="space-y-2 rounded-lg bg-muted p-4 text-sm">
                <p className="font-medium">{words.frame(frame.id)}</p>
                {note && (
                    <p className="text-muted-foreground">
                        <Rich text={note} />
                    </p>
                )}
            </div>
        );
    }

    const roles = ROLES.filter((role) => fields.some(([, fieldRole]) => fieldRole === role));
    const note = words.note(frame.id);
    return (
        <div className="space-y-4">
            {note && (
                <p className="text-sm text-muted-foreground">
                    <Rich text={note} />
                </p>
            )}
            {quiz && (
                <p className="text-sm font-medium text-gold-foreground" aria-live="polite">
                    {t("bytes.quizHint", { shown: shown.size, total: fields.length })}
                </p>
            )}
            <ol dir="ltr" className="flex flex-wrap gap-1.5" aria-label={t("bytes.title")}>
                {fields.map(([hex, role, key], i) => (
                    <li key={i} className="flex">
                        <button
                            type="button"
                            aria-pressed={pinned === i}
                            onClick={() => pin(i)}
                            onPointerEnter={(event) => event.pointerType === "mouse" && setHovered(i)}
                            onPointerLeave={() => setHovered(null)}
                            className={cn("flex cursor-pointer flex-col gap-1 rounded-md px-2 py-1.5 text-start outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring", lit === i && "ring-2 ring-primary")}
                            style={{ background: roleColor(role) }}
                        >
                            <span className="font-mono text-[15px] font-semibold tracking-wide whitespace-pre-wrap">{hex}</span>
                            {known(i) ? (
                                <span dir="auto" className="text-[11px] text-foreground/75">
                                    {words.field(key).name}
                                </span>
                            ) : (
                                // A blank the width of a short name: the real one would give its length away
                                <span className="h-[1.1em] w-12 rounded-sm bg-foreground/15 text-[11px]">
                                    <span className="sr-only">{t("bytes.hidden")}</span>
                                </span>
                            )}
                        </button>
                    </li>
                ))}
            </ol>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label={t("bytes.legend")}>
                {roles.map((role) => (
                    <li key={role} className="flex items-center gap-1.5">
                        <span aria-hidden="true" className="size-3 rounded-sm border border-foreground/15" style={{ background: roleColor(role) }} />
                        {t(`role.${role}`)}
                    </li>
                ))}
            </ul>
            <dl className="grid gap-x-6 gap-y-0 sm:grid-cols-2">
                {fields.map(([hex, role, key], i) => (
                    <div
                        key={i}
                        hidden={!known(i)}
                        // Not when the click was on a glossary term in the text, or inside the note it opened
                        onClick={(event) => (event.target as HTMLElement).closest("button, [role=dialog]") || pin(i)}
                        onPointerEnter={(event) => event.pointerType === "mouse" && setHovered(i)}
                        onPointerLeave={() => setHovered(null)}
                        className={cn("flex items-start gap-3 border-b py-2 text-sm", lit === i && "bg-accent/60")}
                    >
                        <dt dir="ltr" className="max-w-[45%] min-w-16 shrink-0 rounded-sm px-1.5 py-0.5 text-center font-mono text-xs font-semibold break-words" style={{ background: roleColor(role) }}>
                            {hex}
                        </dt>
                        <dd>
                            <span className="font-semibold">{words.field(key).name}.</span> <Rich text={words.field(key).note} />
                        </dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}
