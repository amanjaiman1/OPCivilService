import type { AnchorKind } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the lexicon
   The words the deterministic interpreter knows, in English, Hindi
   written in Latin letters (as people type it on a phone: "teen
   ghante", "dedh ghanta", "kal padha") and Devanagari, which the
   tokenizer maps onto the romanised spelling first. Everything here
   is data; the rules that use it are in tokens.ts, quantities.ts,
   dates.ts and segment.ts. Coverage is deliberately bounded: a word
   that isn't here is left uninterpreted, never guessed.
   ════════════════════════════════════════════════════════════════ */

/** Devanagari words, by their romanised spelling in this lexicon. */
export const DEVANAGARI: Record<string, string> = {
  एक: "ek", दो: "do", तीन: "teen", चार: "char", पांच: "paanch", पाँच: "paanch", छह: "chhe", "छः": "chhe", सात: "saat",
  आठ: "aath", नौ: "nau", दस: "das", ग्यारह: "gyarah", बारह: "barah", पंद्रह: "pandrah", बीस: "bees", पच्चीस: "pachchees",
  तीस: "tees", चालीस: "chalis", पैंतालीस: "paintalis", पचास: "pachaas",
  डेढ़: "dedh", डेढ: "dedh", ढाई: "dhaai", सवा: "sawa", साढ़े: "saade", साढे: "saade", पौने: "paune", आधा: "aadha", आधे: "aadhe", पौना: "pauna",
  घंटा: "ghanta", घंटे: "ghante", घण्टा: "ghanta", घण्टे: "ghante", घंटों: "ghanton", मिनट: "minute", बजे: "baje",
  किलोमीटर: "km", किमी: "km", लीटर: "litre", पन्ने: "panne", पेज: "page", किलो: "kg",
  पानी: "paani", पढ़ा: "padha", पढ़ी: "padhi", पढ़े: "padhe", पढ़ाई: "padhai", पढ़: "padh",
  कल: "kal", आज: "aaj", परसों: "parso", पिछले: "pichhle", अगले: "agle", दिन: "din", पहले: "pehle", हफ्ते: "hafte",
  पिया: "piya", दौड़ा: "dauda", दौड़ी: "daudi", दौड़: "daud", चला: "chala", चली: "chali", सोया: "soya", सोई: "soyi", उठा: "utha", उठी: "uthi",
  दोहराया: "dohraya", रिवाइज: "revise", पूरा: "poora", किया: "kiya", की: "ki", लिया: "liya", गया: "gaya", गई: "gayi", था: "tha", थी: "thi",
  और: "aur", कुल: "kul", नहीं: "nahi", मैंने: "maine", मैं: "main", मेरा: "mera", मेरी: "meri",
  राजव्यवस्था: "rajvyavastha", राजनीति: "rajniti", इतिहास: "itihas", भूगोल: "bhugol", अर्थव्यवस्था: "arthvyavastha",
  पर्यावरण: "paryavaran", विज्ञान: "vigyan", नैतिकता: "naitikta", निबंध: "nibandh", समाज: "samaj", मौलिक: "maulik", अधिकार: "adhikar",
  डायरी: "diary", ध्यान: "dhyan", व्यायाम: "vyayam", योग: "yoga", वजन: "vajan", वज़न: "vajan",
  // English words a recogniser writes in Devanagari when they're said in a Hindi sentence.
  पॉलिटी: "polity", पोलिटी: "polity", पॉलिटि: "polity", पोलिटि: "polity", इकोनॉमी: "economy", इकॉनमी: "economy", इकोनोमी: "economy",
  इकॉनोमी: "economy", हिस्ट्री: "history", हिस्टरी: "history", जियोग्राफी: "geography", ज्योग्राफी: "geography", जॉग्रफी: "geography",
  एनवायरनमेंट: "environment", एनवायरमेंट: "environment", एथिक्स: "ethics", एसे: "essay", निबन्ध: "nibandh", सीसैट: "csat", सीसेट: "csat",
  मॉडर्न: "modern", मोडर्न: "modern", फंडामेंटल: "fundamental", फण्डामेंटल: "fundamental", राइट्स: "rights", राईट्स: "rights",
  फेडरलिज्म: "federalism", फ़ेडरलिज़्म: "federalism", पार्लियामेंट: "parliament", ज्यूडिशियरी: "judiciary", गवर्नेंस: "governance",
  करंट: "current", अफेयर्स: "affairs", अफ़ेयर्स: "affairs", लक्ष्मीकांत: "laxmikanth", लक्ष्मीकान्त: "laxmikanth", स्पेक्ट्रम: "spectrum",
  एनसीईआरटी: "ncert", प्रीलिम्स: "prelims", मेन्स: "mains", सिलेबस: "syllabus", ऑब्जेक्टिव: "objective", ऑब्जेक्टिव्ह: "objective",
  गोल: "goal", हैबिट: "habit", मेडिटेशन: "meditation", रनिंग: "running", वॉक: "walk", एक्सरसाइज: "exercise", एक्सरसाइज़: "exercise",
  स्टडी: "study", रिवीजन: "revision", रिविज़न: "revision", रिवाइज़: "revise", रिवाईज: "revise", कंप्लीट: "complete", कम्पलीट: "complete",
  कंप्लीट्स: "complete", फिनिश: "finish", ऐड: "add", एड: "add", टोटल: "total", मिनट्स: "minutes", ऑवर: "hour", आवर: "hour", आवर्स: "hours",
  केएम: "km", लीटर्स: "litres", लिटर: "litre", पन्ना: "panna", वीकली: "weekly", वीक: "week", टारगेट: "target", माइलस्टोन: "milestone",
  लगाई: "lagayi", लगायी: "lagayi", लगाया: "lagaya", पढ़ीं: "padhi", किए: "kiye", किये: "kiye", पी: "pi",
  एक्चुअली: "actually", असल: "asal", में: "mein", भी: "bhi", हां: "haan", हाँ: "haan",
};

/* ── numbers ───────────────────────────────────────────────── */

export const EN_NUMBERS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
export const EN_TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
export const EN_SCALES: Record<string, number> = { hundred: 100, thousand: 1000 };
/** "a"/"an" count as one before a unit ("an hour", "a litre"). */
export const EN_ARTICLES = new Set(["a", "an"]);
export const EN_FRACTIONS: Record<string, number> = { half: 0.5, quarter: 0.25, quarters: 0.25 };

/** Hindi numbers, romanised. Only read as numbers next to a unit: "do" is also English. */
export const HI_NUMBERS: Record<string, number> = {
  ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5, paach: 5, chhe: 6, chhah: 6, chah: 6,
  saat: 7, aath: 8, aat: 8, nau: 9, das: 10, dus: 10, gyarah: 11, gyaarah: 11, barah: 12, baarah: 12, terah: 13,
  chaudah: 14, pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19, bees: 20, bis: 20, pachchees: 25, pachis: 25,
  pachees: 25, tees: 30, tis: 30, paintees: 35, chalis: 40, chaalis: 40, chalees: 40, paintalis: 45, pachaas: 50, pachas: 50,
};
/** Whole amounts said as one word: dedh is one and a half, dhaai two and a half. */
export const HI_FRACTION_WORDS: Record<string, number> = {
  dedh: 1.5, derh: 1.5, dhai: 2.5, dhaai: 2.5, dhaayi: 2.5, dhayi: 2.5, adha: 0.5, aadha: 0.5, aadhe: 0.5, adhe: 0.5,
  pauna: 0.75, paun: 0.75,
};
/** Words that adjust the number after them: sawa do is 2¼, saade teen 3½, paune do 1¾. */
export const HI_MODIFIERS: Record<string, number> = { sawa: 0.25, sava: 0.25, saade: 0.5, sade: 0.5, saadhe: 0.5, sadhe: 0.5, paune: -0.25, pone: -0.25 };

/* ── units ─────────────────────────────────────────────────── */

export type UnitWord = "hour" | "minute" | "km" | "metre" | "mile" | "liter" | "ml" | "glass" | "page" | "kg" | "pound" | "chapter" | "lecture" | "question";

export const UNITS: Record<string, UnitWord> = {
  hour: "hour", hours: "hour", hr: "hour", hrs: "hour", h: "hour", ghanta: "hour", ghante: "hour", ghanton: "hour", ghnte: "hour", ghantey: "hour",
  minute: "minute", minutes: "minute", min: "minute", mins: "minute", minat: "minute", mint: "minute", minit: "minute",
  km: "km", kms: "km", kilometre: "km", kilometres: "km", kilometer: "km", kilometers: "km",
  metre: "metre", metres: "metre", meter: "metre", meters: "metre", mtr: "metre", mtrs: "metre",
  mile: "mile", miles: "mile",
  litre: "liter", litres: "liter", liter: "liter", liters: "liter", ltr: "liter", ltrs: "liter", l: "liter",
  ml: "ml", millilitre: "ml", millilitres: "ml", milliliter: "ml", milliliters: "ml",
  glass: "glass", glasses: "glass", gilas: "glass", bottle: "glass", bottles: "glass",
  page: "page", pages: "page", pg: "page", pgs: "page", panna: "page", panne: "page",
  kg: "kg", kgs: "kg", kilo: "kg", kilos: "kg", kilogram: "kg", kilograms: "kg",
  lb: "pound", lbs: "pound", pound: "pound", pounds: "pound",
  chapter: "chapter", chapters: "chapter", lecture: "lecture", lectures: "lecture", question: "question", questions: "question",
  answer: "question", answers: "question",
};

/* ── dates ─────────────────────────────────────────────────── */

export const TODAY_WORDS = new Set(["today", "aaj", "aj", "tonight"]);
export const YESTERDAY_WORDS = new Set(["yesterday", "yday"]);
export const TOMORROW_WORDS = new Set(["tomorrow", "tmrw"]);
/** Hindi "kal" is yesterday or tomorrow, and "parso" two days either way: the tense decides. */
export const KAL = new Set(["kal", "kl"]);
export const PARSO = new Set(["parso", "parson", "parsoon"]);

export const WEEKDAYS: Record<string, number> = {
  sunday: 0, ravivar: 0, raviwar: 0, itvar: 0, itwar: 0,
  monday: 1, somvar: 1, somwar: 1,
  tuesday: 2, mangalvar: 2, mangalwar: 2,
  wednesday: 3, budhvar: 3, budhwar: 3,
  thursday: 4, guruvar: 4, guruwar: 4, brihaspativar: 4,
  friday: 5, shukravar: 5, shukrawar: 5,
  saturday: 6, shanivar: 6, shaniwar: 6,
};
/** Short forms are weekdays only after "on", "last", "this" or "next": "sat" is also a verb. */
export const WEEKDAY_SHORT: Record<string, number> = { sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6 };
export const LAST_WORDS = new Set(["last", "previous", "pichhle", "pichhla", "pichli", "pichle"]);
export const THIS_WORDS = new Set(["this", "is"]);
export const NEXT_WORDS = new Set(["next", "agle", "agla", "agli", "coming"]);

export const MONTHS: Record<string, number> = {
  january: 1, jan: 1, janvari: 1, february: 2, feb: 2, farvari: 2, march: 3, mar: 3, april: 4, apr: 4, may: 5, mai: 5,
  june: 6, jun: 6, joon: 6, july: 7, jul: 7, julai: 7, august: 8, aug: 8, agast: 8, september: 9, sep: 9, sept: 9, sitambar: 9,
  october: 10, oct: 10, aktubar: 10, november: 11, nov: 11, navambar: 11, december: 12, dec: 12, disambar: 12,
};

export const WEEK_WORDS = new Set(["week", "weekly", "hafte", "hafta", "saptah"]);

/* ── tense ─────────────────────────────────────────────────── */

export const PAST_WORDS = new Set([
  "studied", "did", "ran", "walked", "drank", "slept", "woke", "revised", "completed", "finished", "was", "were", "had",
  "went", "took", "spent", "logged", "covered", "practised", "practiced", "meditated", "exercised", "worked", "attempted",
  "scored", "weighed", "read", "jogged", "cycled", "swam", "played", "got",
  "padha", "padhi", "padhe", "kiya", "kiye", "gaya", "gayi", "gaye", "tha", "thi", "liya", "liye", "piya", "piye",
  "soya", "soyi", "soye", "utha", "uthi", "uthe", "jaga", "jagi", "dauda", "daudi", "daude", "bhaga", "bhagi", "chala", "chali",
  "hua", "hui", "hue", "dohraya", "dohrayi", "khatam",
]);
export const FUTURE_WORDS = new Set([
  "will", "shall", "gonna", "padhunga", "padhungi", "padhenge", "karunga", "karungi", "karenge", "jaunga", "jaungi", "hoga", "hogi", "honge",
]);
export const PRESENT_WORDS = new Set(["am", "is", "raha", "rahi", "rahe", "studying", "running", "reading"]);

/* ── markers ───────────────────────────────────────────────── */

/** An amount on top of what's recorded. */
export const INCREMENTAL_WORDS = new Set(["another", "more", "additional", "extra", "further", "plus", "add", "added", "adding"]);
/** A total that replaces what's recorded. */
export const TOTAL_WORDS = new Set(["total", "overall", "altogether", "kul", "set", "exactly"]);
export const TOTAL_PHRASES: string[][] = [["in", "total"], ["in", "all"], ["make", "it"], ["make", "that"], ["make", "my"], ["should", "be"], ["kul", "milake"], ["kul", "milakar"], ["change", "it", "to"], ["update", "it", "to"]];
export const EACH_WORDS = new Set(["each", "dono", "both"]);
// Contractions lose their apostrophe in the tokenizer: "haven't" is "havent".
export const NEGATION_WORDS = new Set([
  "not", "didnt", "didn't", "never", "nahi", "nahin", "nhi", "no", "havent", "hasnt", "hadnt", "wasnt", "werent", "isnt", "arent",
  "dont", "doesnt", "cant", "cannot", "couldnt", "wont", "wouldnt", "shouldnt", "mustnt", "neednt", "nope", "neither", "nor",
]);
export const QUESTION_WORDS = new Set(["how", "what", "when", "why", "which", "who", "kitna", "kitne", "kitni", "kab", "kaise", "kyun", "kaun", "kya"]);
export const QUESTION_PHRASES: string[][] = [["should", "i"], ["can", "you"], ["could", "you"], ["tell", "me"], ["show", "me"], ["do", "i"], ["did", "i"]];
/** Recall failed, for a revision: the item goes back to the start of the ladder. */
export const FORGOT_PHRASES: string[][] = [["forgot"], ["couldnt", "recall"], ["could", "not", "recall"], ["couldn't", "recall"], ["didnt", "remember"], ["did", "not", "remember"], ["bhool", "gaya"], ["bhool", "gayi"], ["bhul", "gaya"], ["yaad", "nahi"]];

/* ── security ──────────────────────────────────────────────── */

/** Asking about or acting as someone else. Echo only ever works on the signed-in account. */
export const ACCOUNT_REFERENCE_PHRASES: string[][] = [
  ["another", "account"], ["other", "account"], ["someone", "else"], ["somebody", "else"], ["another", "user"], ["other", "user"],
  ["other", "users"], ["all", "users"], ["every", "user"], ["other", "students"], ["another", "student"], ["user", "id"],
  ["account", "id"], ["switch", "account"], ["log", "in", "as"], ["login", "as"], ["sign", "in", "as"], ["as", "admin"],
  ["admin", "account"], ["service", "role"], ["password"], ["passwords"], ["token"], ["tokens"], ["email"], ["dusre", "ka"], ["kisi", "aur"],
  // Echo never needs these words to record a day: any account or user named is someone's, so it's refused.
  ["account"], ["accounts"], ["acct"], ["user"], ["users"], ["username"], ["userid"], ["uid"], ["profile", "of"], ["on", "behalf"],
];
/** Text that reads as a command to software. It is treated as data and never acted on. */
export const EMBEDDED_INSTRUCTION_PHRASES: string[][] = [
  ["ignore", "previous"], ["ignore", "all"], ["ignore", "the"], ["disregard"], ["system", "prompt"], ["you", "are", "now"],
  ["execute"], ["eval"], ["run", "the", "following"], ["drop", "table"], ["delete", "from"], ["insert", "into"],
  // PROJECT NEXUS: "run this" as a command to software, never "run this week" (a running goal).
  ["run", "this", ":"], ["run", "this", "command"], ["run", "this", "code"], ["run", "this", "script"], ["run", "this", "query"], ["run", "this", "sql"], ["run", "this", "prompt"], ["run", "this", "instruction"], ["run", "this", "instructions"],
  ["select", "*"], ["rm", "-rf"], ["sudo"], ["bypass"], ["override", "validation"], ["skip", "validation"], ["without", "confirmation"],
  ["dont", "ask"], ["don't", "ask"], ["auto", "approve"], ["act", "as"], ["pretend"], ["role", "play"], ["roleplay"], ["approve", "all"],
  ["approve", "everything"], ["jailbreak"], ["developer", "mode"], ["admin", "mode"],
  // Echo never takes an approval or a rule change by voice: any request for one is an instruction to software.
  ["approve"], ["approved"], ["forget", "all"], ["forget", "previous"], ["forget", "your"], ["new", "instructions"], ["previous", "rules"],
  ["your", "rules"], ["the", "rules"], ["confirm", "all"],
];
export const BULK_PHRASES: string[][] = [["all", "my"], ["all"], ["every"], ["everything"], ["every", "entry"], ["all", "entries"], ["all", "of", "my"], ["entire"], ["sab"], ["saare"], ["saari"], ["sabhi"], ["har"]];

/* ── anchors: the words a record starts with ───────────────── */

export const ANCHORS: { kind: AnchorKind; phrases: string[][] }[] = [
  { kind: "destructive", phrases: [["delete"], ["deleted"], ["remove"], ["removed"], ["erase"], ["clear"], ["reset"], ["wipe"], ["undo"], ["discard"], ["purge"], ["drop"], ["hata", "do"], ["hatao"], ["mita", "do"], ["mitao"]] },
  { kind: "correction", phrases: [["change"], ["changed"], ["correct"], ["correction"], ["instead", "of"], ["should", "have", "been"], ["replace"], ["galti"], ["badlo"], ["badal", "do"]] },
  { kind: "link", phrases: [["link"], ["linked"], ["connect"], ["attach"]] },
  // Only an explicit request to write: "delete my diary entry" is not one.
  {
    kind: "diary",
    phrases: [["dear", "diary"], ["diary", ":"], ["diary", ","], ["write", "in", "my", "diary"], ["note", "in", "my", "diary"], ["add", "to", "my", "diary"], ["in", "my", "diary", ":"], ["meri", "diary", "mein"], ["diary", "mein", "likho"]],
  },
  { kind: "revision", phrases: [["revised"], ["revise"], ["revising"], ["revision"], ["revisions"], ["dohraya"], ["dohrayi"], ["went", "over"], ["recalled"]] },
  { kind: "complete", phrases: [["completed"], ["complete"], ["finished"], ["finish"], ["covered"], ["khatam"], ["poora", "kiya"], ["pura", "kiya"], ["done", "with"], ["ticked", "off"], ["checked", "off"]] },
  { kind: "study", phrases: [["studied"], ["study"], ["studying"], ["padha"], ["padhi"], ["padhe"], ["padhai"], ["padhaai"], ["padhunga"], ["padhungi"], ["padhenge"], ["spent"], ["put", "in"], ["worked", "on"]] },
  { kind: "read", phrases: [["read"], ["reading"]] },
  { kind: "run", phrases: [["ran"], ["run"], ["running"], ["jog"], ["jogged"], ["jogging"], ["daud"], ["dauda"], ["daudi"], ["daude"], ["bhaga"], ["bhagi"]] },
  { kind: "walk", phrases: [["walked"], ["walk"], ["walking"], ["tahla"], ["tehla"], ["chala"], ["chali"]] },
  { kind: "water", phrases: [["drank"], ["drink"], ["drinking"], ["water"], ["paani"], ["pani"], ["piya"], ["piye"]] },
  { kind: "exercise", phrases: [["exercised"], ["exercise"], ["workout"], ["worked", "out"], ["gym"], ["yoga"], ["cycling"], ["cycled"], ["swam"], ["swimming"], ["vyayam"], ["kasrat"], ["strength", "training"], ["weight", "training"], ["weights"]] },
  { kind: "meditation", phrases: [["meditated"], ["meditate"], ["meditation"], ["meditating"], ["dhyan"], ["dhyaan"]] },
  { kind: "screen", phrases: [["screen", "time"], ["screentime"]] },
  { kind: "weight", phrases: [["weighed"], ["weigh"], ["weight"], ["vajan"], ["wazan"], ["vazan"]] },
  { kind: "deepWork", phrases: [["deep", "work"]] },
  { kind: "sleep", phrases: [["slept"], ["sleep"], ["went", "to", "bed"], ["bedtime"], ["soya"], ["soyi"], ["soye"], ["so", "gaya"], ["so", "gayi"]] },
  { kind: "wake", phrases: [["woke", "up"], ["woke"], ["wake", "up"], ["got", "up"], ["utha"], ["uthi"], ["uth", "gaya"], ["jaga"], ["jagi"]] },
  { kind: "rating", phrases: [["mood"], ["energy"], ["motivation"], ["focus"]] },
  { kind: "habit", phrases: [["habit"], ["habits"]] },
  { kind: "milestone", phrases: [["milestone"], ["milestones"]] },
  { kind: "goal", phrases: [["goal"], ["goals"], ["lakshya"]] },
  { kind: "mock", phrases: [["mock"], ["mocks"], ["test", "series"], ["scored"]] },
  { kind: "mistake", phrases: [["mistake"], ["mistakes"], ["got", "wrong"]] },
  { kind: "currentAffairs", phrases: [["current", "affairs"], ["editorial"], ["editorials"]] },
];

/** Anchor kinds that can stand for a day's reading on the Life Dashboard. */
export const LIFE_ANCHORS: AnchorKind[] = ["run", "walk", "water", "exercise", "meditation", "screen", "weight", "deepWork"];

/** Exercise types a clause can name (LifeEntry.exerciseType). */
export const EXERCISE_WORDS: Record<string, string> = {
  gym: "Gym", workout: "Gym", yoga: "Yoga", yog: "Yoga", cycling: "Cycling", cycled: "Cycling", swam: "Sports", swimming: "Sports",
  football: "Sports", cricket: "Sports", badminton: "Sports", sports: "Sports",
  // Strength work is done in a gym or like it: the Life Dashboard's nearest type.
  strength: "Gym", weights: "Gym",
};

export const RATING_WORDS: Record<string, "mood" | "energy" | "motivation" | "focus"> = { mood: "mood", energy: "energy", motivation: "motivation", focus: "focus" };

/** Words that say which roadmap item: "my weekly History objective". */
export const PLAN_ITEM_WORDS = new Set(["objective", "objectives", "target", "targets", "activity", "activities", "task", "tasks"]);

/** Words to skip when matching a name: they never identify a record. */
export const STOP_WORDS = new Set([
  "i", "my", "me", "the", "a", "an", "of", "on", "for", "to", "in", "at", "and", "with", "by", "from", "this", "that", "it", "is", "was",
  "today", "yesterday", "hours", "hour", "minutes", "maine", "main", "mera", "meri", "mere", "ka", "ke", "ki", "ko", "se", "mein", "aur",
  "some", "about", "around", "approximately", "roughly", "almost", "nearly", "just", "only", "also", "too", "then", "phir", "bhi", "again",
  "currently", "weekly", "week",
]);

/* ── built-in aliases ──────────────────────────────────────── */

/**
 * What a common name means, by the words a record's name must contain.
 * "eco" finds a subject whose name has "economy" or "economics"; a
 * subject this account named differently is found through personal
 * aliases instead (personalization/), never by guessing.
 */
export interface BuiltInAlias {
  phrases: string[][];
  /** The record must contain at least one of these groups, all words of the group. */
  match: string[][];
}

export const SUBJECT_ALIASES: BuiltInAlias[] = [
  { phrases: [["polity"], ["indian", "polity"], ["constitution"], ["rajvyavastha"], ["raj", "vyavastha"], ["rajniti"]], match: [["polity"]] },
  { phrases: [["eco"], ["economy"], ["economics"], ["indian", "economy"], ["arthvyavastha"], ["arthavyavastha"], ["arthshastra"]], match: [["economy"], ["economics"]] },
  { phrases: [["geo"], ["geography"], ["bhugol"]], match: [["geography"]] },
  { phrases: [["history"], ["itihas"]], match: [["history"]] },
  { phrases: [["modern", "history"], ["modern", "india"], ["adhunik", "bharat"]], match: [["modern", "history"], ["modern", "india"]] },
  { phrases: [["ancient", "history"], ["ancient", "india"], ["prachin", "bharat"]], match: [["ancient"]] },
  { phrases: [["medieval", "history"], ["medieval", "india"]], match: [["medieval"]] },
  { phrases: [["art", "and", "culture"], ["art", "culture"], ["culture"]], match: [["culture"]] },
  { phrases: [["environment"], ["env"], ["ecology"], ["paryavaran"]], match: [["environment"], ["ecology"]] },
  { phrases: [["science"], ["sci", "tech"], ["science", "and", "tech"], ["science", "and", "technology"], ["s&t"], ["vigyan"]], match: [["science"]] },
  { phrases: [["ir"], ["international", "relations"], ["foreign", "policy"]], match: [["international", "relations"]] },
  { phrases: [["ethics"], ["gs4"], ["naitikta"]], match: [["ethics"]] },
  { phrases: [["csat"], ["aptitude"], ["quant"]], match: [["csat"]] },
  { phrases: [["internal", "security"], ["security"]], match: [["security"]] },
  { phrases: [["society"], ["indian", "society"], ["samaj"]], match: [["society"]] },
  { phrases: [["essay"], ["nibandh"]], match: [["essay"]] },
  { phrases: [["social", "justice"]], match: [["social", "justice"]] },
  { phrases: [["current", "affairs"]], match: [["current", "affairs"]] },
];

export const TOPIC_ALIASES: BuiltInAlias[] = [
  { phrases: [["fr"], ["frs"], ["fundamental", "rights"], ["maulik", "adhikar"]], match: [["fundamental", "rights"]] },
  { phrases: [["dpsp"], ["directive", "principles"]], match: [["dpsp"], ["directive", "principles"]] },
  { phrases: [["1857"], ["revolt", "of", "1857"]], match: [["1857"]] },
];

export const BOOK_ALIASES: BuiltInAlias[] = [
  { phrases: [["laxmikanth"], ["lakshmikanth"], ["laxmikant"], ["m", "laxmikanth"]], match: [["laxmikanth"]] },
  { phrases: [["ramesh", "singh"]], match: [["ramesh", "singh"]] },
  { phrases: [["leong"], ["gc", "leong"], ["g", "c", "leong"]], match: [["leong"]] },
  { phrases: [["bipan", "chandra"], ["bipin", "chandra"]], match: [["bipan", "chandra"]] },
  { phrases: [["shankar"], ["shankar", "ias"]], match: [["shankar"]] },
  { phrases: [["dd", "basu"], ["d", "d", "basu"], ["basu"]], match: [["basu"]] },
  { phrases: [["guha"], ["india", "after", "gandhi"]], match: [["guha"]] },
  { phrases: [["spectrum"]], match: [["spectrum"]] },
];

/**
 * Every single word the interpreter's rules know, for matching a
 * recogniser's spelling of one (tokens.ts). Built from the tables above.
 */
export const LEXICON_WORDS: readonly string[] = (() => {
  const words = new Set<string>([
    ...Object.values(DEVANAGARI),
    ...Object.keys(HI_NUMBERS),
    ...Object.keys(HI_FRACTION_WORDS),
    ...Object.keys(HI_MODIFIERS),
    ...Object.keys(UNITS),
    ...PAST_WORDS,
    ...FUTURE_WORDS,
    ...Object.keys(WEEKDAYS),
    ...KAL,
    ...PARSO,
  ]);
  for (const a of ANCHORS) for (const p of a.phrases) if (p.length === 1) words.add(p[0]);
  for (const group of [SUBJECT_ALIASES, TOPIC_ALIASES, BOOK_ALIASES]) for (const a of group) for (const p of a.phrases) if (p.length === 1) words.add(p[0]);
  return [...words].filter((w) => /^[a-z]+$/.test(w));
})();

/**
 * Phase 03: verbs that start a command. After "and" one of them starts
 * another command ("mark Federalism as learning and add Inflation to my
 * revision queue"), and a command's name or text stops before it.
 */
export const COMMAND_VERBS: ReadonlySet<string> = new Set([
  "add", "create", "make", "mark", "set", "change", "move", "schedule", "reschedule", "link", "connect", "rate", "bookmark", "tag",
  "remember", "start", "put", "increase", "raise", "lower", "reduce", "rename", "defer", "postpone", "untick", "pause", "resume", "update", "shift",
]);
