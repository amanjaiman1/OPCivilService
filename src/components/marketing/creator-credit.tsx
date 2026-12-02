import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CREATOR } from "@/content/creator";
import { PAGES } from "@/lib/seo/pages";
import { cn } from "@/lib/utils";

/* Who made DoOrDie, where other pages mention him: the home page's
   introduction (components/marketing/home/creator-introduction.tsx) and
   a short card on About, both linking to the Creator page. Drawn in the
   visitor's theme like the rest of those pages; the Creator page has its
   own look. Server components, no script. */

/**
 * His round portrait (the 1:1 crop of the approved photograph), or the AJ
 * monogram when there is none. Decorative: his name is always beside it.
 */
export function CreatorAvatar({ size, className }: { size: number; className?: string }) {
  const photo = CREATOR.portrait;
  return (
    <span
      className={cn("relative block shrink-0 overflow-hidden rounded-full ring-1 ring-line", className)}
      style={{ width: size, height: size }}
      aria-hidden
    >
      {photo ? (
        <Image src={photo.crops[0].src} alt="" width={size * 2} height={size * 2} sizes={`${size}px`} className="h-full w-full object-cover" />
      ) : (
        <span className="grid h-full w-full place-items-center bg-accent/10 font-display text-xs font-bold text-accent">{CREATOR.initials}</span>
      )}
    </span>
  );
}

/** About's short introduction to the person behind DoOrDie. Not the biography: that is on his page. */
export function CreatorIntroCard() {
  return (
    <section aria-labelledby="creator-intro-title" className="my-12 rounded-3xl border border-line bg-card p-6 shadow-soft sm:p-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <CreatorAvatar size={72} />
        <div className="min-w-0">
          <p className="eyebrow text-accent">The person behind DoOrDie</p>
          <h2 id="creator-intro-title" className="mt-2 font-display text-xl font-bold tracking-snugg text-paper sm:text-2xl">
            {CREATOR.name}, {CREATOR.designation.replace(" & ", " and ")}
          </h2>
          <p className="mt-3 text-[0.98rem] leading-relaxed text-paper/70">
            DoOrDie is designed and built by {CREATOR.name}, a software engineer who works on connected, reliable digital
            products. His page tells why DoOrDie exists, the engineering behind it and where to find him.
          </p>
          <Link
            href={PAGES.creator.path}
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline"
          >
            Meet {CREATOR.name} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
