/* ════════════════════════════════════════════════════════════════
   THE CREATOR
   Who made DoOrDie, for the Creator page (/creator), its metadata, its
   structured data, its social card and the links to it. Every public
   fact about him is written here once, so the visible page, the JSON-LD
   and the metadata can never disagree.

   What may go here: what the owner supplied or approved for publication
   (docs/creator-page/CREATOR_CONTENT_SOURCES.md). Another professional
   shares the name and has a different LinkedIn and GitHub identity:
   nothing of theirs belongs here, and the page never mentions them.

   What never goes here: an email address, a phone number, where he
   lives, family, marks or CGPA, health, an employer, an award or a
   certification nobody has confirmed, or anything about his own exam
   preparation. The page presents him only as the software engineer who
   created DoOrDie. tests/seo-creator.test.ts scans this file and the
   page's components for those.

   The copy in CREATOR_PAGE is proposed, creator-voiced copy awaiting the
   owner's approval (the pull request lists it). Facts it states about
   the product are the product as it is today: content/product-status.ts,
   the Trust Center and the docs it cites.
   ════════════════════════════════════════════════════════════════ */

import { PRODUCT_MODULES } from "@/content/product-status";

export interface FocusArea {
  name: string;
  /** Where DoOrDie shows it: the product's own facts, not a claim of mastery. */
  shown: string;
}

const availableModules = PRODUCT_MODULES.filter((m) => m.status === "available").length;

/** His areas of work: listed on the page, and Person `knowsAbout` in the markup. */
const FOCUS: FocusArea[] = [
  { name: "Software engineering", shown: "A TypeScript codebase whose rules, data and pages are checked by automated tests." },
  { name: "Full-stack application development", shown: "Interfaces, application logic and backend services, in one product." },
  { name: "Digital product development", shown: `${availableModules} connected modules, each available to every account today.` },
  { name: "Database architecture", shown: "PostgreSQL with row-level security that keeps every account's records apart." },
  { name: "System design", shown: "Modules that each own one kind of record, which the rest read rather than copy." },
  { name: "User experience", shown: "Four themes, a Show me how lesson for each main feature, layouts made for phones as much as laptops." },
  { name: "Application reliability", shown: "Offline use, versioned saves that merge across devices, and recovery copies." },
];

export interface CreatorProfile {
  /** The verified profile, as it is linked. */
  href: string;
  /** What a visitor reads on the button. */
  label: string;
  /** The address without the scheme, shown under the label. */
  display: string;
}

export interface CreatorPortrait {
  /** Under public/. The page, the social card and the Person's image use it. */
  src: string;
  width: number;
  height: number;
  /** Only ever for the authentic, approved photograph. */
  alt: string;
  /** A 12×16 copy, shown blurred while the photograph loads. */
  blurDataURL: string;
  /**
   * Crops of the same photograph at the aspect ratios Google asks for in a
   * profile's `image` (1:1, 4:3, 16:9). Cropped only, never altered.
   */
  crops: { src: string; width: number; height: number }[];
}

export interface CreatorEducation {
  institution: string;
  degree: string;
  field: string;
  /** As displayed: "2020–2024". */
  years: string;
}

export interface Creator {
  name: string;
  givenName: string;
  familyName: string;
  /** For the monogram, when there is no portrait. */
  initials: string;
  /** Schema.org `jobTitle`, and the first half of the designation. */
  jobTitle: string;
  /** The line under the name, everywhere it appears. */
  designation: string;
  /** The byline: Person `description`. */
  description: string;
  /** The public username he uses on GitHub: Person `alternateName`. */
  handle: string;
  linkedin: CreatorProfile;
  github: CreatorProfile;
  /** Null hides the education section and drops `alumniOf`. */
  education: CreatorEducation | null;
  /** Null shows the AJ monogram instead, and leaves `image` out of the markup. */
  portrait: CreatorPortrait | null;
  /** The areas of work the page lists, for Person `knowsAbout`. */
  focus: string[];
  /** When the profile was first published, for ProfilePage `dateCreated`. */
  published: string;
}

export const CREATOR: Creator = {
  name: "Aman Jaiman",
  givenName: "Aman",
  familyName: "Jaiman",
  initials: "AJ",
  jobTitle: "Software Engineer",
  designation: "Software Engineer & Creator of DoOrDie",
  description: "Software engineer and creator of DoOrDie.",
  handle: "amanjaiman1",
  linkedin: {
    href: "https://in.linkedin.com/in/aman-jaiman",
    label: "Connect on LinkedIn",
    display: "in.linkedin.com/in/aman-jaiman",
  },
  github: {
    href: "https://github.com/amanjaiman1",
    label: "Explore GitHub",
    display: "github.com/amanjaiman1",
  },
  // As the owner supplied it, and as his public LinkedIn profile lists the
  // programme and years. The exact degree wording and graduation status are
  // for the owner to confirm before this is merged.
  education: {
    institution: "Lovely Professional University",
    degree: "Bachelor of Technology",
    field: "Computer Science",
    years: "2020–2024",
  },
  // Supplied by the owner for this page on 2 December 2026. Re-encoded as
  // WebP with every metadata block removed (the original had no EXIF).
  portrait: {
    src: "/creator/aman-jaiman.webp",
    width: 768,
    height: 1024,
    alt: "Aman Jaiman, software engineer and creator of DoOrDie",
    blurDataURL:
      "data:image/webp;base64,UklGRmYAAABXRUJQVlA4IFoAAAAQAgCdASoMABAAA4BaJQBYdhwtxsW4Ga8AAP7VFBedGX6GcviupMvyv83lq3NSX/gbHwH+GaSZy0+MX6RCJaPgLPfxxw0AhK83CvInuGtwG1fUHwNkMUQAAAA=",
    crops: [
      { src: "/creator/aman-jaiman-1x1.webp", width: 768, height: 768 },
      { src: "/creator/aman-jaiman-4x3.webp", width: 768, height: 576 },
      { src: "/creator/aman-jaiman-16x9.webp", width: 768, height: 432 },
    ],
  },
  focus: FOCUS.map((f) => f.name),
  published: "2026-12-02",
};

/** The profiles Person `sameAs` lists: exactly the two verified ones. */
export const CREATOR_SAME_AS: string[] = [CREATOR.linkedin.href, CREATOR.github.href];

/* ── The home page's introduction ──────────────────────────────────
   A short, third-person introduction on the home page, right after how
   DoOrDie fits together, which sends readers to /creator for the rest.
   It is not a second biography: it says only what the Creator page and
   the Person markup already say, and nothing about his own exams. */

export const CREATOR_INTRODUCTION = {
  eyebrow: "The mind behind DoOrDie",
  body: `DoOrDie was designed and built by ${CREATOR.name}, a software engineer focused on creating thoughtful, reliable digital products. The platform brings connected engineering and intuitive design together to help civil services students organise their preparation and understand their progress.`,
  meet: "Meet the creator",
} as const;

/* ── The page's copy ───────────────────────────────────────────── */

export interface JourneyStage {
  title: string;
  items: string[];
}

export interface EngineeringCard {
  id: "stack" | "ecosystem" | "sync" | "privacy" | "design" | "reliability";
  kicker: string;
  title: string;
  body: string;
  /** A line of scope, in smaller type, where a reader could assume more. */
  scope?: string;
}

export interface TechGroup {
  title: string;
  items: { name: string; role: string }[];
}

export interface Principle {
  title: string;
  body: string;
}

export const CREATOR_PAGE = {
  hero: {
    eyebrow: "The human behind the technology",
    statement: "Building technology with purpose.",
    intro: [
      "I am a software engineer and the creator of DoOrDie, a digital platform designed to bring clarity, structure and consistency to civil services preparation.",
      "My work focuses on transforming complex problems into intuitive digital experiences through thoughtful engineering, connected systems and purposeful design.",
      "DoOrDie brings that philosophy to life by helping students organise their preparation, understand their progress and focus on the work that matters.",
    ],
  },

  engineer: {
    kicker: "The engineer",
    title: "An engineer. A builder. A problem solver.",
    body: [
      "Software engineering, to me, is more than writing code. It is about understanding problems deeply, designing systems thoughtfully and building experiences that make technology genuinely useful.",
      "My background in Computer Science provides the foundation for my work across application development, system architecture, databases and digital product design.",
      "I am particularly interested in building connected software systems that combine reliable engineering with intuitive user experiences.",
      "DoOrDie reflects this approach: a product where individual features are designed to work together as a coherent system rather than isolated tools.",
    ],
    focusTitle: "Professional focus",
    focusIntro: "Each area, and where DoOrDie shows it.",
    focus: FOCUS,
  },

  education: {
    kicker: "Education",
    note: "A foundation in Computer Science and engineering, supporting an interest in software development, system design and solving practical problems through technology.",
  },

  story: {
    kicker: "Why DoOrDie exists",
    title: "Ambition deserves better tools.",
    lead: "Civil services preparation is a demanding, long-term journey. Students manage vast syllabi, daily study sessions, revision schedules, mock examinations, personal goals and an enormous amount of information.",
    body: [
      "Too often, these activities become fragmented across notebooks, spreadsheets and disconnected applications.",
    ],
    pull: "DoOrDie was created to address that fragmentation.",
    after: [
      "The idea was to build a connected digital preparation environment where students can plan, execute, track, reflect and improve through one coherent platform.",
      "Instead of adding another complicated tool to an already demanding journey, DoOrDie aims to simplify the process and give students a clearer understanding of their preparation.",
    ],
    journeyCaption: "From fragmented preparation to one connected system",
    journey: [
      {
        title: "Fragmented preparation",
        items: ["Separate notebooks", "Spreadsheets", "Disconnected study plans", "Scattered revision records", "Difficult progress assessment"],
      },
      {
        title: "Thoughtful engineering",
        items: ["Connected data", "Structured workflows", "Meaningful analytics", "Reliable synchronisation", "Human-centred interface design"],
      },
      {
        // The product's own names (lib/features.ts, lib/nav.ts); all available today.
        title: "One preparation ecosystem",
        items: ["Roadmap", "Goals", "Habits", "Daily Journal", "Revision", "Mock Analytics", "Mistake Tracker", "Performance Review"],
      },
    ] satisfies JourneyStage[],
  },

  engineering: {
    kicker: "Engineering",
    title: "Designed thoughtfully. Engineered deliberately.",
    intro:
      "DoOrDie brings together modern web technologies, connected application architecture and reliable data systems to create a focused preparation experience.",
    cards: [
      {
        id: "stack",
        kicker: "Full-stack application",
        title: "One application, end to end",
        body: "Interfaces built with React and Next.js, application logic written in TypeScript, and backend services for accounts, files and data on Supabase and PostgreSQL. The public pages are rendered on the server; the app runs in the browser and installs like an app.",
      },
      {
        id: "ecosystem",
        kicker: "Connected preparation ecosystem",
        title: "Every module reads the same record",
        body: "Each kind of record lives in one module and the others read it, so nothing is copied and an edit shows everywhere. One Daily Journal entry moves the streak, habits, goals and the Performance Review at once.",
      },
      {
        id: "sync",
        kicker: "Data synchronisation",
        title: "In step on every device",
        body: "Sign in on a phone, tablet or computer and the same account follows. Work carries on offline and syncs when the connection returns. When two devices change the same account their edits are merged, and if both changed the same thing, the other version is kept in Settings rather than lost.",
      },
      {
        id: "privacy",
        kicker: "Privacy-conscious architecture",
        title: "Private by design",
        body: "The database itself keeps each account's records apart, and database tests check that one account can't read another's. The Study Coach works from fixed rules in the browser, so no AI model or outside service receives a student's records. There are no ads.",
      },
      {
        id: "design",
        kicker: "Product design",
        title: "Designed around people",
        body: "Four themes, from Crimson Liquid Glass to Dark, a Reduce transparency setting and respect for reduced motion. Text colours are measured against WCAG AA, and each main feature has a Show me how lesson: a short demonstration, then a practice on example records where nothing is saved.",
      },
      {
        id: "reliability",
        kicker: "Reliability and data protection",
        title: "Built to protect the record",
        body: "Saves are versioned, so an out-of-date device can't overwrite newer work, and a recovery copy is kept before anything is replaced or restored. Data Guardian keeps encrypted backups of each student's preparation snapshot outside the main database, and every student can download all of their data at any time.",
        scope: "Data Guardian covers the preparation snapshot. Uploaded files and sign-in records are outside it.",
      },
    ] satisfies EngineeringCard[],
  },

  stack: {
    kicker: "Technology",
    title: "What DoOrDie is built with",
    intro: "The technologies and practices in the product today, taken from its codebase. They describe the project, not certifications.",
    groups: [
      {
        title: "Application development",
        items: [
          { name: "Next.js", role: "App Router, with the public pages rendered on the server" },
          { name: "React", role: "Every interface, on the site and in the app" },
          { name: "TypeScript", role: "The whole codebase" },
          { name: "Tailwind CSS", role: "Design tokens behind the four themes" },
        ],
      },
      {
        title: "Application architecture",
        items: [
          { name: "Zustand", role: "The account's data store on each device" },
          { name: "PostgreSQL", role: "Every account's records, with row-level security" },
          { name: "Supabase", role: "Sign-in, the database, private file storage and live updates" },
          { name: "Service worker", role: "Offline use and installing it like an app" },
        ],
      },
      {
        title: "Deployment and engineering",
        items: [
          { name: "Vercel", role: "Hosting and scheduled jobs" },
          { name: "GitHub", role: "Source control and reviewed changes" },
          { name: "GitHub Actions", role: "Automated checks and scheduled workflows" },
        ],
      },
      {
        title: "Quality and reliability",
        items: [
          { name: "Automated testing", role: "Unit tests for the rules, the data and the public pages" },
          { name: "Playwright", role: "Browser tests and the screenshots on this site" },
          { name: "Database access controls", role: "Row-level security, tested in an in-memory Postgres" },
          { name: "Data synchronisation", role: "Versioned saves and three-way merges" },
          { name: "Encrypted backups", role: "Data Guardian, for preparation snapshots" },
        ],
      },
    ] satisfies TechGroup[],
  },

  product: {
    kicker: "Built with purpose",
    // A no-break space keeps the name and its dash together on one line.
    title: "DoOrDie\u00a0— Bringing structure to ambition.",
    body: "A connected civil services preparation platform designed to make daily planning, study tracking, revision and performance assessment simpler and more meaningful.",
    highlights: [
      "A Daily Journal entry holds the day: hours by subject, topics, revisions, mocks and mood.",
      "Subject Progress follows the syllabus topic by topic, from untouched to mastered.",
      "Revision brings topics back at growing gaps of 1, 3, 7, 14, 30 and 60 days.",
      "Mock Analytics and the Mistake Tracker show where marks are won and lost.",
      "Roadmap, Goals, Habits and the Performance Review measure themselves from those records.",
    ],
    free: "Free for every student, with no ads. Not affiliated with UPSC.",
  },

  philosophy: {
    kicker: "Engineering philosophy",
    // The section's statement, not a quotation: it is attributed to him only
    // once he approves it (docs/creator-page/CREATOR_CONTENT_SOURCES.md).
    statement: "Technology should simplify the journey, not become another obstacle in it.",
    highlight: "simplify the journey",
    principles: [
      { title: "Build with purpose", body: "Every feature should address a meaningful problem." },
      { title: "Design for people", body: "Technology should feel intuitive, accessible and understandable." },
      { title: "Engineer for reliability", body: "Protect data, test carefully and build systems that can evolve responsibly." },
      { title: "Improve continuously", body: "Useful products are refined through feedback, thoughtful iteration and consistent engineering." },
    ] satisfies Principle[],
  },

  letter: {
    kicker: "A letter",
    title: "A message to everyone using DoOrDie",
    body: [
      "Every ambitious journey comes with uncertainty, challenges and countless small decisions.",
      "DoOrDie was built with the belief that technology can make those decisions a little easier.",
      "The purpose of this platform is not to promise success or replace the effort required to achieve it. Its purpose is to give students a better environment in which to plan, stay organised, understand their progress and continue moving forward.",
      "As a software engineer, I believe that the best products are not necessarily the ones with the most features, but the ones that make a meaningful difference in the lives of the people using them.",
      "DoOrDie is an ongoing commitment to that belief.",
      "Thank you for making it a part of your journey.",
    ],
  },

  connect: {
    kicker: "Connect",
    title: "Connect with me",
    body: "I share professional updates on LinkedIn, and my profile is on GitHub.",
    // No personal address: the contact page is the public way in.
    contact: {
      before: "For a question, feedback or a bug in DoOrDie, the ",
      link: "contact page",
      after: " is the quickest way to reach the team.",
    },
  },

  closing: {
    role: "Software Engineer. Creator of DoOrDie.",
    purpose: "Building technology with purpose.",
  },
} as const;
