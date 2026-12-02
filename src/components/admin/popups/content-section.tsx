"use client";

/* The words of a campaign, and the blocks under the headline: text,
   lists, callouts, images, a poll, a rating, a countdown, buttons. */

import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { fromLocalInput, toLocalInput } from "@/components/admin/ui";
import { CATEGORY_LABEL } from "@/lib/popups/content";
import { LIMITS, newBlockId } from "@/lib/popups/schema";
import { IMAGE_ASPECTS, POPUP_CATEGORIES, RATING_SCALES, type ActionKind, type PopupBlock, type PopupBlockType, type PopupCategory, type PopupContent, type PopupDefinition } from "@/lib/popups/types";
import { ActionEditor, Check, EditorSection, ImageField, NumberField, ToneSelect, type Linkable } from "./fields";

const BLOCK_LABEL: Record<PopupBlockType, string> = {
  heading: "Heading",
  paragraph: "Paragraph",
  list: "List",
  callout: "Callout",
  divider: "Divider",
  image: "Image",
  poll: "Poll",
  rating: "Rating or yes/no question",
  countdown: "Countdown",
  button: "Button",
};

/** Buttons in the text may do anything but submit (there's one Send, at the bottom). */
export const BLOCK_BUTTON_KINDS: readonly ActionKind[] = [
  "navigate",
  "open_appearance",
  "open_capture",
  "open_help",
  "open_announcement",
  "open_changelog",
  "external",
  "youtube",
];

export const ASPECT_LABEL: Record<(typeof IMAGE_ASPECTS)[number], string> = {
  "16:9": "Wide (16:9)",
  "4:3": "Standard (4:3)",
  "1:1": "Square",
  "3:4": "Tall (3:4)",
  auto: "As uploaded",
};

function newBlock(type: PopupBlockType, taken: string[]): PopupBlock {
  const id = newBlockId(taken);
  switch (type) {
    case "heading":
      return { id, type, text: "" };
    case "paragraph":
      return { id, type, text: "" };
    case "list":
      return { id, type, items: [""], ordered: false };
    case "callout":
      return { id, type, tone: "info", title: null, text: "" };
    case "divider":
      return { id, type };
    case "image":
      return { id, type, media: null, alt: "", aspect: "auto", caption: null };
    case "poll": {
      const a = newBlockId([...taken, id]);
      const b = newBlockId([...taken, id, a]);
      return {
        id,
        type,
        question: "",
        description: null,
        options: [
          { id: a, label: "" },
          { id: b, label: "" },
        ],
        multiple: false,
        maxSelections: 1,
        closesAt: null,
        results: "after_vote",
        allowChange: false,
      };
    }
    case "rating":
      return { id, type, question: "", scale: "stars", followUp: null };
    case "countdown":
      return { id, type, label: "", target: new Date(Date.now() + 7 * 86_400_000).toISOString(), endedText: "It's here." };
    case "button":
      return { id, type, action: { kind: "navigate", label: "Take a look", target: null } };
  }
}

export function ContentSection({
  name,
  onName,
  definition,
  onDefinition,
  linkable,
  disabled,
}: {
  name: string;
  onName: (v: string) => void;
  definition: PopupDefinition;
  onDefinition: (update: (d: PopupDefinition) => PopupDefinition) => void;
  linkable: Linkable | null;
  disabled: boolean;
}) {
  const c = definition.content;
  const set = (patch: Partial<PopupContent>) => onDefinition((d) => ({ ...d, content: { ...d.content, ...patch } }));
  const setBlocks = (update: (b: PopupBlock[]) => PopupBlock[]) => onDefinition((d) => ({ ...d, content: { ...d.content, blocks: update(d.content.blocks) } }));
  const blocks = c.blocks;
  const questions = blocks.filter((b) => b.type === "poll" || b.type === "rating").length;
  const images = blocks.filter((b) => b.type === "image").length;
  const full = blocks.length >= LIMITS.blocks;

  const canAdd = (t: PopupBlockType) =>
    !full && !((t === "poll" || t === "rating") && questions >= LIMITS.questions) && !(t === "image" && images >= 2);

  return (
    <div className="space-y-4">
      <EditorSection title="Campaign" description="For the Admin Center only. Students never see the name.">
        <Field label="Name" hint="3 to 120 characters, so you can find it later.">
          <Input value={name} maxLength={LIMITS.name[1]} disabled={disabled} onChange={(e) => onName(e.target.value)} placeholder="Mock test analysis launch" />
        </Field>
        <Field label="Kind of message" hint="Sorts it in the Admin Center and picks the small label above the headline when there's no eyebrow.">
          <Select value={c.category} disabled={disabled} onChange={(e) => set({ category: e.target.value as PopupCategory })}>
            {POPUP_CATEGORIES.map((k) => (
              <option key={k} value={k}>
                {CATEGORY_LABEL[k]}
              </option>
            ))}
          </Select>
        </Field>
      </EditorSection>

      <EditorSection title="Words" description="What students read first. Plain text: write it the way DoOrDie speaks.">
        <Field label="Eyebrow" optional hint={`A few words above the headline. Up to ${LIMITS.eyebrow} characters.`}>
          <Input value={c.eyebrow ?? ""} maxLength={LIMITS.eyebrow} disabled={disabled} onChange={(e) => set({ eyebrow: e.target.value || null })} placeholder="New in Mocks" />
        </Field>
        <Field label="Headline" hint={`${LIMITS.headline[0]} to ${LIMITS.headline[1]} characters. It's also the dialog's name for screen readers.`}>
          <Input value={c.headline} maxLength={LIMITS.headline[1]} disabled={disabled} onChange={(e) => set({ headline: e.target.value })} placeholder="See where every mark went" />
        </Field>
        <Field label="Subtitle" optional hint={`One sentence under the headline. Up to ${LIMITS.subtitle} characters.`}>
          <Input value={c.subtitle ?? ""} maxLength={LIMITS.subtitle} disabled={disabled} onChange={(e) => set({ subtitle: e.target.value || null })} />
        </Field>
      </EditorSection>

      <EditorSection
        title="Blocks"
        description={`Up to ${LIMITS.blocks} blocks under the headline, ${LIMITS.questions} of them questions and 2 of them images. Text takes **bold**, *italic*, lines starting with - or 1., and [a link](https://…).`}
      >
        {!blocks.length && <p className="text-xs text-paper/55">No blocks: the headline and subtitle say it all.</p>}
        <ol className="space-y-3">
          {blocks.map((b, i) => (
            <li key={b.id} className="rounded-xl border border-line bg-paper/[0.02] p-3.5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-paper/70">
                  {i + 1}. {BLOCK_LABEL[b.type]}
                </p>
                <div className="flex gap-1">
                  <IconAction label={`Move block ${i + 1} up`} disabled={disabled || i === 0} onClick={() => setBlocks((bs) => move(bs, i, -1))}>
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                  </IconAction>
                  <IconAction label={`Move block ${i + 1} down`} disabled={disabled || i === blocks.length - 1} onClick={() => setBlocks((bs) => move(bs, i, 1))}>
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                  </IconAction>
                  <IconAction label={`Remove block ${i + 1}`} disabled={disabled} onClick={() => setBlocks((bs) => bs.filter((x) => x.id !== b.id))}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </IconAction>
                </div>
              </div>
              <BlockEditor
                block={b}
                definition={definition}
                linkable={linkable}
                disabled={disabled}
                onChange={(nb) => setBlocks((bs) => bs.map((x) => (x.id === b.id ? nb : x)))}
                taken={blocks.flatMap((x) => [x.id, ...(x.type === "poll" ? x.options.map((o) => o.id) : [])])}
              />
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Add a block" className="min-w-[12rem] flex-1">
            <Select
              value=""
              disabled={disabled || full}
              onChange={(e) => {
                const t = e.target.value as PopupBlockType;
                if (t) setBlocks((bs) => [...bs, newBlock(t, bs.flatMap((x) => [x.id, ...(x.type === "poll" ? x.options.map((o) => o.id) : [])]))]);
              }}
            >
              <option value="">{full ? `${LIMITS.blocks} blocks is the most` : "Choose a kind of block…"}</option>
              {(Object.keys(BLOCK_LABEL) as PopupBlockType[]).map((t) => (
                <option key={t} value={t} disabled={!canAdd(t)}>
                  {BLOCK_LABEL[t]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </EditorSection>

      <EditorSection title="Footer" description="Small print under the buttons.">
        <Field label="Footer" optional hint={`Up to ${LIMITS.footer} characters.`}>
          <Textarea value={c.footer ?? ""} maxLength={LIMITS.footer} disabled={disabled} onChange={(e) => set({ footer: e.target.value || null })} className="min-h-[64px]" />
        </Field>
        <Field label="Signed" optional hint="Who it's from, like “The DoOrDie team”.">
          <Input value={c.attribution ?? ""} maxLength={LIMITS.attribution} disabled={disabled} onChange={(e) => set({ attribution: e.target.value || null })} />
        </Field>
      </EditorSection>
    </div>
  );
}

function move<T>(list: T[], i: number, by: -1 | 1): T[] {
  const j = i + by;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

function IconAction({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid h-8 w-8 place-items-center rounded-full border border-line text-paper/65 transition-colors hover:bg-[var(--nav-hover)] hover:text-paper disabled:opacity-35"
    >
      {children}
    </button>
  );
}

function BlockEditor({
  block: b,
  onChange,
  definition,
  linkable,
  disabled,
  taken,
}: {
  block: PopupBlock;
  onChange: (b: PopupBlock) => void;
  definition: PopupDefinition;
  linkable: Linkable | null;
  disabled: boolean;
  taken: string[];
}) {
  switch (b.type) {
    case "heading":
      return (
        <Field label="Heading">
          <Input value={b.text} maxLength={LIMITS.heading} disabled={disabled} onChange={(e) => onChange({ ...b, text: e.target.value })} />
        </Field>
      );
    case "paragraph":
      return (
        <Field label="Text" hint={`Up to ${LIMITS.paragraph.toLocaleString("en-IN")} characters. A long paragraph reads better as an announcement with a button to it.`}>
          <Textarea value={b.text} maxLength={LIMITS.paragraph} disabled={disabled} onChange={(e) => onChange({ ...b, text: e.target.value })} className="min-h-[110px]" />
        </Field>
      );
    case "list":
      return (
        <div className="space-y-2">
          {b.items.map((it, k) => (
            <div key={k} className="flex gap-2">
              <Input
                aria-label={`Item ${k + 1}`}
                value={it}
                maxLength={LIMITS.listItem}
                disabled={disabled}
                onChange={(e) => onChange({ ...b, items: b.items.map((x, j) => (j === k ? e.target.value : x)) })}
              />
              <IconAction label={`Remove item ${k + 1}`} disabled={disabled} onClick={() => onChange({ ...b, items: b.items.filter((_, j) => j !== k) })}>
                <X className="h-3.5 w-3.5" aria-hidden />
              </IconAction>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button size="sm" variant="ghost" disabled={disabled || b.items.length >= LIMITS.listItems} onClick={() => onChange({ ...b, items: [...b.items, ""] })}>
              <Plus className="h-3.5 w-3.5" aria-hidden /> Add an item
            </Button>
            <Check checked={b.ordered} disabled={disabled} onChange={(ordered) => onChange({ ...b, ordered })} label="Numbered" />
          </div>
        </div>
      );
    case "callout":
      return (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <ToneSelect value={b.tone} disabled={disabled} onChange={(tone) => onChange({ ...b, tone })} />
            <Field label="Title" optional>
              <Input value={b.title ?? ""} maxLength={LIMITS.calloutTitle} disabled={disabled} onChange={(e) => onChange({ ...b, title: e.target.value || null })} />
            </Field>
          </div>
          <Field label="Text">
            <Textarea value={b.text} maxLength={LIMITS.calloutText} disabled={disabled} onChange={(e) => onChange({ ...b, text: e.target.value })} className="min-h-[72px]" />
          </Field>
        </div>
      );
    case "divider":
      return <p className="text-xs text-paper/55">A thin line between the blocks above and below.</p>;
    case "image":
      return (
        <div className="space-y-3">
          <ImageField label="Image" value={b.media} disabled={disabled} onChange={(media) => onChange({ ...b, media })} />
          <Field label="Description for screen readers" hint="What the image shows, in a sentence. Required to publish.">
            <Input value={b.alt} maxLength={LIMITS.imageAlt} disabled={disabled} onChange={(e) => onChange({ ...b, alt: e.target.value })} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Shape">
              <Select value={b.aspect} disabled={disabled} onChange={(e) => onChange({ ...b, aspect: e.target.value as typeof b.aspect })}>
                {IMAGE_ASPECTS.map((a) => (
                  <option key={a} value={a}>
                    {ASPECT_LABEL[a]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Caption" optional>
              <Input value={b.caption ?? ""} maxLength={LIMITS.caption} disabled={disabled} onChange={(e) => onChange({ ...b, caption: e.target.value || null })} />
            </Field>
          </div>
        </div>
      );
    case "poll":
      return (
        <div className="space-y-3">
          <Field label="Question">
            <Input value={b.question} maxLength={LIMITS.pollQuestion} disabled={disabled} onChange={(e) => onChange({ ...b, question: e.target.value })} />
          </Field>
          <Field label="More about it" optional>
            <Input value={b.description ?? ""} maxLength={LIMITS.pollDescription} disabled={disabled} onChange={(e) => onChange({ ...b, description: e.target.value || null })} />
          </Field>
          <div className="space-y-2">
            <p className="text-[0.78rem] font-semibold text-paper/60">Answers</p>
            {b.options.map((o, k) => (
              <div key={o.id} className="flex gap-2">
                <Input
                  aria-label={`Answer ${k + 1}`}
                  value={o.label}
                  maxLength={LIMITS.pollOption}
                  disabled={disabled}
                  onChange={(e) => onChange({ ...b, options: b.options.map((x) => (x.id === o.id ? { ...x, label: e.target.value } : x)) })}
                />
                <IconAction
                  label={`Remove answer ${k + 1}`}
                  disabled={disabled || b.options.length <= LIMITS.pollOptions[0]}
                  onClick={() => {
                    const options = b.options.filter((x) => x.id !== o.id);
                    onChange({ ...b, options, maxSelections: Math.min(b.maxSelections, Math.max(1, options.length)) });
                  }}
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </IconAction>
              </div>
            ))}
            <Button
              size="sm"
              variant="ghost"
              disabled={disabled || b.options.length >= LIMITS.pollOptions[1]}
              onClick={() => onChange({ ...b, options: [...b.options, { id: newBlockId(taken), label: "" }] })}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden /> Add an answer
            </Button>
          </div>
          <Check
            checked={b.multiple}
            disabled={disabled}
            onChange={(multiple) => onChange({ ...b, multiple, maxSelections: multiple ? Math.min(2, b.options.length) : 1 })}
            label="Students may choose more than one"
          />
          {b.multiple && (
            <NumberField label="At most" value={b.maxSelections} min={1} max={Math.max(1, b.options.length)} suffix="answers" disabled={disabled} onChange={(maxSelections) => onChange({ ...b, maxSelections })} />
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Results" hint="Counts only, never who chose what.">
              <Select value={b.results} disabled={disabled} onChange={(e) => onChange({ ...b, results: e.target.value as typeof b.results })}>
                <option value="after_vote">Shown to a student after they vote</option>
                <option value="never">Kept for the Admin Center</option>
              </Select>
            </Field>
            <Field label="Closes" optional hint="In your time zone. After this it shows the results, or a closed note.">
              <Input type="datetime-local" value={toLocalInput(b.closesAt)} disabled={disabled} onChange={(e) => onChange({ ...b, closesAt: fromLocalInput(e.target.value) })} />
            </Field>
          </div>
          <Check checked={b.allowChange} disabled={disabled} onChange={(allowChange) => onChange({ ...b, allowChange })} label="Students may change their vote" />
        </div>
      );
    case "rating":
      return (
        <div className="space-y-3">
          <Field label="Question">
            <Input value={b.question} maxLength={LIMITS.ratingQuestion} disabled={disabled} onChange={(e) => onChange({ ...b, question: e.target.value })} />
          </Field>
          <Field label="Answer with">
            <Select value={b.scale} disabled={disabled} onChange={(e) => onChange({ ...b, scale: e.target.value as (typeof RATING_SCALES)[number] })}>
              <option value="stars">1 to 5 stars</option>
              <option value="emoji">Five faces, from very unhappy to very happy</option>
              <option value="yesno">Yes or no</option>
            </Select>
          </Field>
          <Check
            checked={Boolean(b.followUp)}
            disabled={disabled}
            onChange={(on) => onChange({ ...b, followUp: on ? { prompt: "Anything you'd like to add?", maxLength: 280 } : null })}
            label="Ask for a few words as well"
            description="Written answers are shown in the results without the student's name or email."
          />
          {b.followUp && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Follow-up question">
                <Input
                  value={b.followUp.prompt}
                  maxLength={LIMITS.followUpPrompt}
                  disabled={disabled}
                  onChange={(e) => onChange({ ...b, followUp: { ...b.followUp!, prompt: e.target.value } })}
                />
              </Field>
              <NumberField
                label="Longest answer"
                value={b.followUp.maxLength}
                min={LIMITS.followUpLength[0]}
                max={LIMITS.followUpLength[1]}
                suffix="characters"
                disabled={disabled}
                onChange={(maxLength) => onChange({ ...b, followUp: { ...b.followUp!, maxLength } })}
              />
            </div>
          )}
        </div>
      );
    case "countdown":
      return (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Label">
              <Input value={b.label} maxLength={LIMITS.countdownLabel} disabled={disabled} onChange={(e) => onChange({ ...b, label: e.target.value })} placeholder="Prelims 2027 in" />
            </Field>
            <Field label="Counts down to" hint="In your time zone.">
              <Input type="datetime-local" value={toLocalInput(b.target || null)} disabled={disabled} onChange={(e) => onChange({ ...b, target: fromLocalInput(e.target.value) ?? "" })} />
            </Field>
          </div>
          <Field label="Afterwards it says">
            <Input value={b.endedText} maxLength={LIMITS.endedText} disabled={disabled} onChange={(e) => onChange({ ...b, endedText: e.target.value })} />
          </Field>
        </div>
      );
    case "button":
      return (
        <ActionEditor
          legend="Button"
          value={b.action}
          onChange={(a) => a && onChange({ ...b, action: a })}
          kinds={BLOCK_BUTTON_KINDS}
          definition={definition}
          linkable={linkable}
          disabled={disabled}
        />
      );
  }
}
