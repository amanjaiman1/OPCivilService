import { ArrowRight, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EFFECT_LABEL, type EntryGuide, type GuideEffectKind } from "@/lib/entry-guides";

const TONE: Record<GuideEffectKind, "accent" | "outline" | "default"> = {
  automatic: "accent",
  optional: "outline",
  next: "default",
};

/**
 * What a useful entry looks like, and what saving it does elsewhere. Words
 * only: it reads nothing from the account and writes nothing to it, so it
 * can sit beside a real form without its example ever becoming a record.
 */
export function GuideExample({ guide, headingLevel = 3 }: { guide: EntryGuide; headingLevel?: 3 | 4 }) {
  const H = headingLevel === 3 ? "h3" : "h4";
  return (
    <div className="space-y-4">
      <section aria-label={`Example: ${guide.example.title}`} className="rounded-2xl border border-dashed border-line bg-paper/[0.03] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <H className="text-[0.82rem] font-semibold text-paper">{guide.example.title}</H>
          <span className="text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-paper/50">Example · not saved</span>
        </div>
        <dl className="mt-3 grid gap-x-4 gap-y-2 text-[0.8rem] sm:grid-cols-[minmax(7rem,auto)_1fr]">
          {guide.example.fields.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-paper/55">{label}</dt>
              <dd className="font-medium text-paper">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-label="When you save">
        <H className="text-[0.82rem] font-semibold text-paper">When you save</H>
        <ul className="mt-2 space-y-2">
          {guide.effects.map((e) => (
            <li key={`${e.module}:${e.text}`} className="flex items-start gap-2.5 text-[0.8rem] leading-relaxed text-paper/75">
              <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="font-semibold text-paper">{e.module}</span>
                {" "}
                <Badge tone={TONE[e.kind]} className="ml-1 align-middle">{EFFECT_LABEL[e.kind]}</Badge>
                <span className="block">{e.text}</span>
              </span>
            </li>
          ))}
        </ul>
        {guide.note && (
          <p className="mt-3 flex items-start gap-2 text-[0.78rem] leading-relaxed text-paper/60">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            {guide.note}
          </p>
        )}
      </section>
    </div>
  );
}
