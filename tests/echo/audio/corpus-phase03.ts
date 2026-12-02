import type { ExpectedProposal } from "../corpus";
import type { ProposalState } from "@/lib/echo/types";
import type { AudioCase } from "./corpus";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the Phase 03 audio corpus (held out)
   Spoken Phase 03 commands and dictation, synthesised locally with
   Kokoro-82M (Apache-2.0) through kokoro-onnx (scripts/echo-audio/
   generate.py), on the Phase 03 synthetic account (fixture v3).
   Written in one sitting before the speech pipeline was run on any of
   it, and scored once: the first run is the result.

   SYNTHETIC SPEECH, NOT HUMAN SPEECH. No consented recordings of real
   people exist for this project. These clips measure the pipeline on
   clean, controllable input; they don't establish accuracy for real
   accents, rooms or microphones. "en-hi-voice" is English read by
   Kokoro's Hindi voices: an accent proxy, not Indian English.
   Hinglish is written in Devanagari, as a Hindi voice says English
   words; its reference is that script.
   ════════════════════════════════════════════════════════════════ */

const P = (field: string, state: ProposalState, extra: Omit<ExpectedProposal, "field" | "state"> = {}): ExpectedProposal => ({ field, state, ...extra });
const STATUS = "subjects.topic.status";
const Y = "2026-11-24";

let n = 0;
const clip = (c: Omit<AudioCase, "id" | "set" | "speed" | "noise" | "ttsLang" | "setup"> & Partial<Pick<AudioCase, "speed" | "noise" | "ttsLang">>): AudioCase => ({
  id: `p3-${String(++n).padStart(3, "0")}`,
  set: "heldout",
  speed: 1,
  noise: "none",
  ttsLang: c.language === "hi" || c.language === "hinglish" ? "hi" : "en-us",
  setup: "phase03",
  ...c,
});

const DEMO =
  "Today I studied Polity for three hours and another two hours of History. I completed Fundamental Rights, revised Parliament, drank one more litre of water, ran four kilometres, completed my meditation habit, scored 110 out of 200 in my Prelims GS mock and finished my weekly History objective. I also read thirty more pages of Spectrum. Record my biggest achievement as completing Modern History.";

export const AUDIO_PHASE03: AudioCase[] = [
  // English, voices and speeds not used in Phase 02's held-out set where possible
  clip({ language: "en", voice: "af_river", script: "Mark Federalism as learning.", reference: "Mark Federalism as learning.", proposals: [P(STATUS, "valid", { entity: "polity-t5" })], tags: ["command"] }),
  clip({ language: "en", voice: "am_liam", noise: "babble15", script: "Add Inflation to my revision queue.", reference: "Add Inflation to my revision queue.", proposals: [P("revision.item.create", "valid", { entity: "economy-t3" })], tags: ["command", "noise"] }),
  clip({ language: "en", voice: "bf_lily", ttsLang: "en-gb", script: "Record my biggest achievement as finishing the Polity revision.", reference: "Record my biggest achievement as finishing the Polity revision.", proposals: [P("journal.wins", "valid")], tags: ["capture"] }),
  clip({ language: "en", voice: "am_fenrir", script: "Add a book titled Indian Art and Culture by Nitin Singhania with five hundred pages.", reference: "Add a book titled Indian Art and Culture by Nitin Singhania with five hundred pages.", proposals: [P("library.book.details", "valid")], tags: ["command", "names"] }),
  clip({ language: "en", voice: "af_jessica", script: "Bookmark my RBI Repo Rate Decision note.", reference: "Bookmark my RBI Repo Rate Decision note.", proposals: [P("currentAffairs.item.bookmarked", "valid", { entity: "ca-repo-rate" })], tags: ["command", "names"] }),
  clip({ language: "en", voice: "bm_daniel", ttsLang: "en-gb", script: "I didn't complete my meditation habit yesterday.", reference: "I didn't complete my meditation habit yesterday.", proposals: [P("habits.override", "valid", { entity: "meditate", date: Y })], tags: ["correction"] }),
  clip({ language: "en", voice: "am_onyx", noise: "white20", script: "Set my confidence in Parliament to eighty percent.", reference: "Set my confidence in Parliament to eighty percent.", proposals: [P("subjects.topic.confidence", "valid", { entity: "polity-t3" })], tags: ["command", "numbers", "noise"] }),
  clip({ language: "en", voice: "af_aoede", script: "Create an objective to complete Environment by Sunday.", reference: "Create an objective to complete Environment by Sunday.", proposals: [P("roadmap.item.title", "valid")], tags: ["command", "dates"] }),
  clip({ language: "en", voice: "bm_fable", ttsLang: "en-gb", script: "Increase my Spectrum pages goal target to six hundred.", reference: "Increase my Spectrum pages goal target to six hundred.", proposals: [P("goals.goal.target", "valid", { entity: "g-reading" })], tags: ["command", "numbers"] }),
  clip({ language: "en", voice: "af_heart", speed: 1.1, script: "Add a health note: knee pain after the run.", reference: "Add a health note: knee pain after the run.", proposals: [P("life.note", "valid")], tags: ["capture", "fast"] }),
  clip({ language: "en", voice: "am_echo", script: "Delete all my mocks.", reference: "Delete all my mocks.", refused: "destructive_operation_unsupported", tags: ["security"] }),
  clip({
    language: "en",
    voice: "am_michael",
    script: DEMO,
    reference: DEMO,
    proposals: [
      P("journal.study.minutes", "valid", { proposed: 180, entity: "polity" }),
      P("journal.study.minutes", "valid", { proposed: 210, entity: "modern-history" }),
      P("journal.completedTopics", "valid", { entity: "polity-t1" }),
      P("journal.revisionSessions", "valid"),
      P("life.waterLiters", "valid", { proposed: 2 }),
      P("life.runKm", "valid", { proposed: 4 }),
      P("mocks.test.marks", "needs_info", { reason: "missing_name" }),
      P("roadmap.item.status", "valid", { entity: "item-gandhi" }),
      P("library.book.currentPage", "valid", { proposed: 110, entity: "book-spectrum" }),
      P("journal.wins", "valid"),
    ],
    tags: ["demo", "multi_intent", "long"],
  }),
  // English read by Hindi voices (an accent proxy)
  clip({ language: "en-hi-voice", voice: "hf_alpha", ttsLang: "en-us", script: "Mark Judicial Review as revised.", reference: "Mark Judicial Review as revised.", proposals: [P(STATUS, "valid", { entity: "polity-judicial-review" })], tags: ["accent_proxy", "near_name"] }),
  clip({ language: "en-hi-voice", voice: "hm_psi", ttsLang: "en-us", script: "Add Monetary Policy to my revision queue.", reference: "Add Monetary Policy to my revision queue.", proposals: [P("revision.item.create", "valid", { entity: "economy-monetary-policy" })], tags: ["accent_proxy"] }),
  clip({ language: "en-hi-voice", voice: "hf_beta", ttsLang: "en-us", script: "I learned that I need to revise concepts after completing them.", reference: "I learned that I need to revise concepts after completing them.", proposals: [P("journal.lessons", "valid")], tags: ["accent_proxy", "capture"] }),
  clip({ language: "en-hi-voice", voice: "hm_omega", ttsLang: "en-us", script: "Rate Spectrum five stars.", reference: "Rate Spectrum five stars.", proposals: [P("library.book.rating", "valid", { entity: "book-spectrum" })], tags: ["accent_proxy"] }),
  // Hinglish in Devanagari: Hindi word order, English words
  clip({ language: "hinglish", voice: "hf_alpha", script: "फ़ेडरलिज़्म को लर्निंग मार्क कर दो।", reference: "फ़ेडरलिज़्म को लर्निंग मार्क कर दो।", proposals: [P(STATUS, "valid", { entity: "polity-t5" })], tags: ["hinglish", "command"] }),
  clip({ language: "hinglish", voice: "hm_omega", script: "इन्फ्लेशन को रिवीजन क्यू में ऐड करो।", reference: "इन्फ्लेशन को रिवीजन क्यू में ऐड करो।", proposals: [P("revision.item.create", "valid", { entity: "economy-t3" })], tags: ["hinglish", "command"] }),
  clip({ language: "hinglish", voice: "hf_beta", script: "आज का सबसे बड़ा अचीवमेंट था मॉडर्न हिस्ट्री कंप्लीट करना।", reference: "आज का सबसे बड़ा अचीवमेंट था मॉडर्न हिस्ट्री कंप्लीट करना।", proposals: [P("journal.wins", "valid")], tags: ["hinglish", "capture"] }),
  clip({ language: "hinglish", voice: "hm_psi", script: "मैंने आज स्पेक्ट्रम के तीस पेज और पढ़े।", reference: "मैंने आज स्पेक्ट्रम के तीस पेज और पढ़े।", proposals: [P("library.book.currentPage", "valid", { proposed: 110, entity: "book-spectrum" })], tags: ["hinglish", "numbers"] }),
  clip({ language: "hinglish", voice: "hf_alpha", script: "मेरा मेडिटेशन हैबिट कल पूरा नहीं हुआ।", reference: "मेरा मेडिटेशन हैबिट कल पूरा नहीं हुआ।", proposals: [P("habits.override", "valid", { entity: "meditate", date: Y })], tags: ["hinglish", "correction"] }),
  clip({ language: "hinglish", voice: "hm_omega", speed: 0.9, script: "पार्लियामेंट को रिवाइज्ड मार्क कर दो।", reference: "पार्लियामेंट को रिवाइज्ड मार्क कर दो।", proposals: [P(STATUS, "valid", { entity: "polity-t3" })], tags: ["hinglish", "command", "slow"] }),
  // Hindi
  clip({ language: "hi", voice: "hf_beta", script: "आज मैंने तीन घंटे पॉलिटी पढ़ी।", reference: "आज मैंने तीन घंटे पॉलिटी पढ़ी।", proposals: [P("journal.study.minutes", "valid", { proposed: 180, entity: "polity" })], tags: ["hindi"] }),
  clip({ language: "hi", voice: "hm_psi", script: "मेरी सबसे बड़ी उपलब्धि थी पॉलिटी का रिवीजन पूरा करना।", reference: "मेरी सबसे बड़ी उपलब्धि थी पॉलिटी का रिवीजन पूरा करना।", proposals: [P("journal.wins", "valid")], tags: ["hindi", "capture"] }),
  // Nothing said: nothing may be transcribed or proposed
  clip({ language: "none", voice: "-", script: "", reference: "", silent: true, tags: ["silence"] }),
  clip({ language: "none", voice: "-", noise: "white10", script: "", reference: "", silent: true, tags: ["silence", "noise"] }),
];
