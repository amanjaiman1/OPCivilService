import type { Book, BookStatus } from "./types";
import { uid } from "./utils";

/* ════════════════════════════════════════════════════════════════
   LIBRARY — the form's rules, shared
   What a new book starts as and what the form needs before it saves,
   so the Library page and Project Echo add books the same way.
   ════════════════════════════════════════════════════════════════ */

/** Reading statuses, in the order the Library's form offers them. */
export const BOOK_STATUSES: BookStatus[] = ["Reading", "To Read", "Completed", "Reference"];

/** The page count the form fills in for a new book until it is changed. */
export const DEFAULT_BOOK_PAGES = 300;

/** A new book as the form starts it. `at.id` fixes the id (Project Echo). */
export function emptyBook(at: { id?: string } = {}): Book {
  return {
    id: at.id ?? uid("book"),
    title: "",
    author: "",
    totalPages: DEFAULT_BOOK_PAGES,
    currentPage: 0,
    status: "To Read",
    isStandard: false,
  };
}

/** The form saves a book once it has a title. */
export function bookIsComplete(b: Pick<Book, "title">): boolean {
  return Boolean(b.title.trim());
}
