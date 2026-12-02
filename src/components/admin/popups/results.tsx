"use client";

/* A campaign's results: counts of accounts from its receipts and answers,
   each shown with what exactly it counts. No figure names a student. */

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/misc";
import { Progress } from "@/components/ui/progress";
import { BarChart } from "@/components/charts/bar-chart";
import { When } from "@/components/admin/ui";
import { adminApi } from "@/lib/platform/client";
import { METRICS, NO_DATA, VIDEO_CAVEAT, percent, rate } from "@/lib/popups/analytics";
import { PLATFORM_LABEL } from "@/lib/popups/content";
import { playerErrorText } from "@/lib/popups/youtube";
import type { BlockFigures, PopupAnalytics, PopupFigures } from "@/lib/popups/types";
import { n } from "./common";

type MetricKey = keyof typeof METRICS;

export function FigureCard({ metric, value, sub }: { metric: MetricKey; value: string; sub?: string }) {
  const m = METRICS[metric];
  return (
    <Card className="flex h-full flex-col p-4">
      <p className="text-xs font-semibold text-paper/65">{m.label}</p>
      <p className="tabular mt-2 text-2xl font-semibold tracking-[-0.03em] text-paper">{value}</p>
      {sub && <p className="tabular text-xs text-paper/60">{sub}</p>}
      <p className="mt-2 text-[0.72rem] leading-relaxed text-paper/50">{m.definition}</p>
    </Card>
  );
}

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

export function ResultsView({ analytics: a }: { analytics: PopupAnalytics }) {
  const t: PopupFigures = a.totals;
  const reached = t.reached;
  const video = a.campaign.mediaKind === "youtube";
  const series = a.series.slice(-30);

  return (
    <div className="space-y-6">
      {a.test && <p className="rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-paper">A test campaign: these figures are the test accounts only.</p>}
      {a.compacted && (
        <p className="rounded-xl border border-line px-4 py-3 text-sm text-paper/75">
          It ended long ago, so its per-student records were removed on <When at={a.compactedAt} date />. The totals were kept; the daily chart, platforms and versions weren&apos;t.
        </p>
      )}

      <section aria-labelledby="reach-h" className="space-y-3">
        <h2 id="reach-h" className="text-sm font-semibold text-paper">
          Reach
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <FigureCard metric="estimate" value={a.estimate?.estimate === null || a.estimate?.estimate === undefined ? "–" : n(a.estimate.estimate)} sub={a.estimate ? a.estimate.basis : "Shown while it runs."} />
          <FigureCard metric="reached" value={n(reached)} />
          <FigureCard metric="impressions" value={n(t.impressions)} sub={reached ? `${(t.impressions / reached).toFixed(1)} per account reached` : undefined} />
          <FigureCard metric="snoozedAccounts" value={n(t.snoozedAccounts)} sub={`${n(t.snoozes)} snoozes in all`} />
        </div>
      </section>

      <section aria-labelledby="response-h" className="space-y-3">
        <h2 id="response-h" className="text-sm font-semibold text-paper">
          What students did
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <FigureCard metric="ctr" value={percent(rate(t.primary, reached))} sub={`${n(t.primary)} pressed the main button`} />
          <FigureCard metric="secondary" value={n(t.secondary)} sub={reached ? percent(rate(t.secondary, reached)) : NO_DATA} />
          <FigureCard metric="ackRate" value={percent(rate(t.acknowledged, reached))} sub={`${n(t.acknowledged)} acknowledged`} />
          <FigureCard metric="completed" value={n(t.completed)} sub={reached ? percent(rate(t.completed, reached)) : NO_DATA} />
          <FigureCard metric="dismissed" value={n(t.dismissed)} sub={reached ? percent(rate(t.dismissed, reached)) : NO_DATA} />
          <FigureCard metric="watchLater" value={n(t.watchLater)} />
          <FigureCard metric="responseRate" value={percent(rate(t.responded, reached))} sub={`${n(t.responded)} answered`} />
          {video && <FigureCard metric="postVideo" value={n(t.postVideo)} />}
        </div>
      </section>

      {!a.compacted && (
        <section aria-labelledby="days-h" className="space-y-3">
          <h2 id="days-h" className="text-sm font-semibold text-paper">
            Accounts reached for the first time, by day
          </h2>
          <Card className="p-4">
            {series.length && series.some((s) => s.reached) ? (
              <BarChart data={series.map((s) => ({ label: day.format(new Date(s.day)), value: s.reached, sublabel: `${s.dismissed} chose Don't show again · ${s.responded} answered` }))} height={160} />
            ) : (
              <p className="text-sm text-paper/55">{NO_DATA}</p>
            )}
            {series.length > 0 && (
              <Disclosure summary="The figures by day" className="mt-3">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-paper/55">
                      <tr>
                        <th className="py-1 pr-3 font-semibold">Day (India time)</th>
                        <th className="py-1 pr-3 font-semibold">Reached</th>
                        <th className="py-1 pr-3 font-semibold">Don&apos;t show again</th>
                        <th className="py-1 font-semibold">Answered</th>
                      </tr>
                    </thead>
                    <tbody className="tabular text-paper/80">
                      {series.map((s) => (
                        <tr key={s.day} className="border-t border-line">
                          <td className="py-1 pr-3">{day.format(new Date(s.day))}</td>
                          <td className="py-1 pr-3">{n(s.reached)}</td>
                          <td className="py-1 pr-3">{n(s.dismissed)}</td>
                          <td className="py-1">{n(s.responded)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Disclosure>
            )}
          </Card>
        </section>
      )}

      {video && (
        <section aria-labelledby="video-h" className="space-y-3">
          <h2 id="video-h" className="text-sm font-semibold text-paper">
            The video
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <FigureCard metric="videoRequested" value={n(t.videoRequested)} sub={reached ? percent(rate(t.videoRequested, reached)) : NO_DATA} />
            <FigureCard metric="videoStarted" value={n(t.videoStarted)} />
            <FigureCard metric="videoEnded" value={n(t.videoEnded)} />
            <FigureCard metric="videoExternal" value={n(t.videoExternal)} />
            <FigureCard metric="videoFailed" value={n(t.videoFailed)} />
          </div>
          {Object.keys(a.videoErrors).length > 0 && (
            <Card className="p-4">
              <p className="mb-2 text-xs font-semibold text-paper/65">Why it couldn&apos;t play</p>
              <ul className="space-y-1 text-sm text-paper/80">
                {Object.entries(a.videoErrors).map(([code, count]) => (
                  <li key={code}>
                    {n(count)} · {code === "unknown" ? "No reason given" : `Error ${code}: ${playerErrorText(Number(code))}`}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <p className="text-xs leading-relaxed text-paper/55">{VIDEO_CAVEAT}</p>
        </section>
      )}

      {a.blocks.length > 0 && (
        <section aria-labelledby="answers-h" className="space-y-3">
          <h2 id="answers-h" className="text-sm font-semibold text-paper">
            Answers
          </h2>
          <div className="grid gap-3 lg:grid-cols-2">
            {a.blocks.map((b) => (
              <BlockResults key={b.id} block={b} campaignId={a.campaign.id} compacted={a.compacted} />
            ))}
          </div>
        </section>
      )}

      {!a.compacted && (Object.keys(a.platforms).length > 0 || a.versions.length > 1) && (
        <section aria-labelledby="where-h" className="grid gap-3 lg:grid-cols-2">
          <h2 id="where-h" className="sr-only">
            Platforms and versions
          </h2>
          {Object.keys(a.platforms).length > 0 && (
            <Card className="p-4">
              <p className="mb-2 text-xs font-semibold text-paper/65">Where it was seen (accounts reached)</p>
              <ul className="space-y-1 text-sm text-paper/80">
                {Object.entries(a.platforms)
                  .sort((x, y) => y[1] - x[1])
                  .map(([p, count]) => (
                    <li key={p} className="flex justify-between gap-3">
                      <span>{PLATFORM_LABEL[p as keyof typeof PLATFORM_LABEL] ?? p}</span>
                      <span className="tabular">{n(count)}</span>
                    </li>
                  ))}
              </ul>
              <p className="mt-2 text-[0.72rem] text-paper/50">As each app reported itself when the campaign appeared.</p>
            </Card>
          )}
          {a.versions.length > 1 && (
            <Card className="p-4">
              <p className="mb-2 text-xs font-semibold text-paper/65">By version (each Show it again starts one)</p>
              <ul className="space-y-1 text-sm text-paper/80">
                {a.versions.map((v) => (
                  <li key={v.version} className="flex justify-between gap-3">
                    <span>Version {v.version}</span>
                    <span className="tabular">
                      {n(v.reached)} reached · {n(v.impressions)} impressions
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
      )}
      <p className="text-xs text-paper/50">
        Worked out <When at={a.generatedAt} seconds />. Unique figures count each account once per version, however often it acted. Tests sent from the editor are never counted.
      </p>
    </div>
  );
}

const RATING_LABEL: Record<string, Record<string, string>> = {
  stars: { "1": "1 star", "2": "2 stars", "3": "3 stars", "4": "4 stars", "5": "5 stars" },
  emoji: { "1": "Very unhappy", "2": "Unhappy", "3": "Neutral", "4": "Happy", "5": "Very happy" },
  yesno: { yes: "Yes", no: "No" },
};

function BlockResults({ block: b, campaignId, compacted }: { block: BlockFigures; campaignId: string; compacted: boolean }) {
  const rows =
    b.type === "poll"
      ? (b.options ?? []).map((o) => ({ key: o.id, label: o.label, count: b.counts[o.id] ?? 0 }))
      : Object.entries(RATING_LABEL[b.scale ?? "stars"] ?? {}).map(([k, label]) => ({ key: k, label, count: b.counts[k] ?? 0 }));
  const denominator = b.type === "poll" && b.multiple ? Math.max(b.total, 1) : Math.max(rows.reduce((s, r) => s + r.count, 0), 1);
  return (
    <Card className="space-y-3 p-4">
      <div>
        <p className="text-sm font-semibold text-paper">{b.question ?? "Question"}</p>
        <p className="tabular text-xs text-paper/55">
          {n(b.total)} {b.total === 1 ? "answer" : "answers"}
          {b.average !== null && ` · average ${b.average.toFixed(2)}`}
          {b.type === "poll" && b.multiple && " · students could choose more than one, so shares add up to more than 100%"}
        </p>
      </div>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.key}>
            <div className="flex justify-between gap-3 text-xs">
              <span className="text-paper/80">{r.label}</span>
              <span className="tabular text-paper/65">
                {n(r.count)} · {b.total ? percent(r.count / denominator) : NO_DATA}
              </span>
            </div>
            <Progress value={b.total ? (r.count / denominator) * 100 : 0} decorative className="mt-1" />
          </li>
        ))}
      </ul>
      {b.texts > 0 && !compacted && <WrittenAnswers campaignId={campaignId} block={b.id} total={b.texts} />}
    </Card>
  );
}

interface ResponsePage {
  total: number;
  limit: number;
  offset: number;
  items: { text: string; value: unknown; at: string }[];
}

function WrittenAnswers({ campaignId, block, total }: { campaignId: string; block: string; total: number }) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<ResponsePage | null>(null);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    adminApi
      .get<ResponsePage>(`popups/${campaignId}/responses?block=${encodeURIComponent(block)}&limit=10&offset=${offset}`)
      .then((p) => live && (setPage(p), setError(null)))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : "Couldn't load them."));
    return () => {
      live = false;
    };
  }, [open, campaignId, block, offset]);

  if (!open) {
    return (
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Read the {n(total)} written {total === 1 ? "answer" : "answers"}
      </Button>
    );
  }
  return (
    <div className="space-y-2 border-t border-line pt-3">
      <p className="text-[0.72rem] text-paper/50">Newest first. Shown without names or emails.</p>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      <ul className="space-y-2">
        {page?.items.map((x, i) => (
          <li key={`${x.at}-${i}`} className="rounded-lg bg-paper/[0.03] px-3 py-2 text-sm text-paper/85">
            <p className="whitespace-pre-line break-words">{x.text}</p>
            <p className="mt-1 text-[0.68rem] text-paper/45">
              {x.value !== null && x.value !== undefined ? `Answered ${String(x.value)} · ` : ""}
              <When at={x.at} />
            </p>
          </li>
        ))}
      </ul>
      {page && page.total > page.limit && (
        <div className="flex items-center justify-between gap-2">
          <Button size="sm" variant="ghost" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - page.limit))}>
            Newer
          </Button>
          <span className="tabular text-xs text-paper/55">
            {offset + 1}–{Math.min(page.total, offset + page.limit)} of {n(page.total)}
          </span>
          <Button size="sm" variant="ghost" disabled={offset + page.limit >= page.total} onClick={() => setOffset(offset + page.limit)}>
            Older
          </Button>
        </div>
      )}
    </div>
  );
}
