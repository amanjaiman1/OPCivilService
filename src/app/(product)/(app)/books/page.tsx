"use client";

import { useMemo, useState } from "react";
import { progressBefore, progressSince } from "@/components/intent/progress-feedback";
import { Plus, BookOpen, Star } from "lucide-react";
import { useChronicle, useHasHydrated } from "@/lib/store";
import type { Book, BookStatus } from "@/lib/types";
import { PageHeader } from "@/components/ui/page-header";
import { Loading } from "@/components/ui/loading";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Chip, EmptyState } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { Field, Input, Select } from "@/components/ui/form";
import { toISODate, uid, sum, cn } from "@/lib/utils";

const STATUSES: BookStatus[] = ["Reading", "To Read", "Completed", "Reference"];

function emptyBook(): Book {
  return {
    id: uid("book"),
    title: "",
    author: "",
    totalPages: 300,
    currentPage: 0,
    status: "To Read",
    isStandard: false,
  };
}

function Stars({ value = 0 }: { value?: number }) {
  return (
    <span className="flex gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          className={cn(
            "h-3 w-3",
            i < value ? "fill-paper text-paper" : "text-paper/20",
          )}
        />
      ))}
    </span>
  );
}

export default function BooksPage() {
  const hydrated = useHasHydrated();
  const books = useChronicle((s) => s.books);
  const updateProgress = useChronicle((s) => s.updateBookProgress);
  const upsert = useChronicle((s) => s.upsertBook);
  const toast = useToast();

  const [filter, setFilter] = useState<BookStatus | "all">("all");
  const [open, setOpen] = useState(false);
  const [attemptedEntry, setAttemptedEntry] = useState(false);
  const [draft, setDraft] = useState<Book>(emptyBook());

  const filtered = useMemo(
    () => books.filter((b) => filter === "all" || b.status === filter),
    [books, filter],
  );

  const stats = useMemo(() => {
    const completed = books.filter((b) => b.status === "Completed").length;
    const reading = books.filter((b) => b.status === "Reading").length;
    const pagesRead = sum(books.map((b) => b.currentPage));
    return { completed, reading, pagesRead };
  }, [books]);

  if (!hydrated) return <Loading />;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Library"
        tagline="The standard books, finished and revised."
        description="UPSC rewards depth over breadth. Track every source from cover to cover — and how many times you've been through it."
        actions={
          <Button
            onClick={() => {
              setDraft(emptyBook());
              setAttemptedEntry(false);
              setOpen(true);
            }}
          >
            <Plus className="h-4 w-4" /> Add book
          </Button>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <Card className="p-5">
          <p className="text-xs text-paper/40">
            Completed
          </p>
          <p className="tabular mt-2 text-2xl font-semibold text-paper">
            {stats.completed}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-paper/40">
            Reading
          </p>
          <p className="tabular mt-2 text-2xl font-semibold text-paper">
            {stats.reading}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-paper/40">
            Pages read
          </p>
          <p className="tabular mt-2 text-2xl font-semibold text-paper">
            {stats.pagesRead.toLocaleString()}
          </p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        <Chip active={filter === "all"} onClick={() => setFilter("all")}>
          All
        </Chip>
        {STATUSES.map((s) => (
          <Chip key={s} active={filter === s} onClick={() => setFilter(s)}>
            {s}
          </Chip>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="No books here"
          description="Add the standard references you're working through."
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((b) => {
            const pct = Math.round((b.currentPage / b.totalPages) * 100);
            return (
              <Card key={b.id} className="flex gap-4 p-5">
                {/* spine */}
                <div className="relative hidden h-28 w-20 shrink-0 overflow-hidden rounded-lg border border-line bg-gradient-to-br from-paper/[0.12] to-paper/[0.02] sm:block">
                  <div className="absolute inset-y-0 left-1.5 w-px bg-paper/15" />
                  {/* The cover only echoes the title beside it, so it's hidden
                      from screen readers. Small enough that a long word
                      ("Contemporary") fits on one line. */}
                  <div className="flex h-full items-center justify-center px-1.5 py-2 text-center" aria-hidden>
                    <span className="line-clamp-4 text-[0.56rem] font-medium leading-[1.2] text-paper/70">
                      {b.title}
                    </span>
                  </div>
                </div>

                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-paper">
                        {b.title}
                      </h3>
                      <p className="truncate text-xs text-paper/45">{b.author}</p>
                    </div>
                    {b.isStandard && (
                      <Badge tone="ghost" className="shrink-0">
                        Standard
                      </Badge>
                    )}
                  </div>

                  <div className="mt-2 flex items-center gap-2">
                    <Badge tone="outline">{b.status}</Badge>
                    {b.rating ? <Stars value={b.rating} /> : null}
                  </div>

                  <div className="mt-auto pt-3">
                    <div className="flex items-center justify-between text-[0.7rem] text-paper/45">
                      <span className="tabular">
                        {b.currentPage} / {b.totalPages} pp
                      </span>
                      <span className="tabular">{pct}%</span>
                    </div>
                    <Progress value={pct} className="mt-1.5" />
                    <input
                      type="range"
                      aria-label={`Pages read in ${b.title}`}
                      aria-valuetext={`${b.currentPage} of ${b.totalPages} pages`}
                      min={0}
                      max={b.totalPages}
                      value={b.currentPage}
                      onChange={(e) =>
                        updateProgress(b.id, parseInt(e.target.value, 10))
                      }
                      className="mt-2 h-1 w-full cursor-pointer appearance-none rounded-full bg-paper/10 accent-accent"
                    />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add a book"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!draft.title.trim()) {
                  setAttemptedEntry(true);
                  return;
                }
                const added = !books.some((b) => b.id === draft.id);
                const before = progressBefore();
                upsert(draft);
                setOpen(false);
                const day = toISODate(new Date());
                toast({
                  title: added ? `“${draft.title.trim()}” added to your library` : "Book updated",
                  description: added ? "Update the page you're on as you read." : undefined,
                  ...progressSince(before, draft.finishedOn ?? day, day),
                });
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Title" error={attemptedEntry && !draft.title.trim() ? "Enter the book title." : undefined}>
            <Input
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="e.g. Indian Polity"
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Author" optional>
              <Input
                value={draft.author}
                onChange={(e) => setDraft({ ...draft, author: e.target.value })}
                placeholder="e.g. M. Laxmikanth"
              />
            </Field>
            <Field label="Status">
              <Select
                value={draft.status}
                onChange={(e) =>
                  setDraft({ ...draft, status: e.target.value as BookStatus })
                }
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Total pages">
              <Input
                type="number"
                value={draft.totalPages}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    totalPages: parseInt(e.target.value, 10) || 1,
                  })
                }
              />
            </Field>
            <Field label="Current page" hint="Use 0 if you haven’t started reading.">
              <Input
                type="number"
                value={draft.currentPage}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    currentPage: parseInt(e.target.value, 10) || 0,
                  })
                }
              />
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}
