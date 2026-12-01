import Link from "next/link";
import { Clock, Gauge, Layers, ListChecks, MinusCircle, TrendingUp } from "lucide-react";
import { pageMetadata } from "@/lib/seo/metadata";
import { PAGES } from "@/lib/seo/pages";
import { PageHero } from "@/components/marketing/page-hero";
import {
  Band,
  CheckList,
  Container,
  CtaBanner,
  Faq,
  FeatureCard,
  Limits,
  RelatedLinks,
  Screenshot,
  SectionHeading,
  Steps,
  type FaqItem,
} from "@/components/marketing/ui";
import { Prose, TableWrap } from "@/components/marketing/prose";
import { SAMPLE_NOTE, SHOTS } from "@/components/marketing/shots";
import { TestimonialStrip } from "@/components/marketing/testimonials";
import { postPath } from "@/content/blog";

const page = PAGES.mocks;
export const metadata = pageMetadata(page);

/**
 * A made-up Prelims GS mock, section by section, read the way the tracker
 * reads it. Invented for this page: no real aspirant's results.
 */
const SAMPLE_SECTIONS: { name: string; questions: number; attempted: number; correct: number }[] = [
  { name: "Polity", questions: 16, attempted: 15, correct: 12 },
  { name: "Economy", questions: 14, attempted: 12, correct: 8 },
  { name: "Environment", questions: 18, attempted: 15, correct: 8 },
  { name: "History", questions: 16, attempted: 11, correct: 8 },
  { name: "Geography", questions: 14, attempted: 12, correct: 9 },
  { name: "Science and technology", questions: 10, attempted: 8, correct: 4 },
  { name: "Current affairs", questions: 12, attempted: 9, correct: 3 },
];

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const section = (name: string) => SAMPLE_SECTIONS.find((s) => s.name === name) ?? SAMPLE_SECTIONS[0];
const wrongOf = (s: (typeof SAMPLE_SECTIONS)[number]) => s.attempted - s.correct;

const FAQS: FaqItem[] = [
  {
    q: "Which mocks can I track?",
    a: (
      <>
        Prelims GS, CSAT, Mains GS, Essay, Optional and sectional tests, from any test series or one you set yourself.
        You name the mock, add the date and the provider, and log it whole or section by section.
      </>
    ),
  },
  {
    q: "Does it import results from my test series?",
    a: (
      <>
        No. You type in the numbers from your result sheet: for a Prelims-style section, the questions, attempts, correct
        answers and the time you spent; for Mains, the marks your evaluator gave out of the maximum. It takes a couple
        of minutes per mock.
      </>
    ),
  },
  {
    q: "How does it handle negative marking?",
    a: (
      <>
        For Prelims-style sections it scores 2 marks per correct answer and deducts 0.66 per wrong one in GS, and 2.5
        and 0.83 in CSAT, close to UPSC&apos;s one-third penalty (the exact figures are two-thirds and five-sixths of a
        mark). Each mock shows the marks lost to wrong answers, and the dashboard shows the average across mocks. To check
        a single paper by hand with the exact third, use the free{" "}
        <Link href={PAGES.negativeMarking.path} className="font-semibold text-accent hover:underline">
          negative marking calculator
        </Link>
        .
      </>
    ),
  },
  {
    q: "What is the mistake notebook for?",
    a: (
      <>
        Wrong answers you want to learn from. Each one keeps the question, your answer, the right answer and why, tagged
        with the type of error. It comes back for review on a schedule until you get it right three times in a row, so
        the same mistake doesn&apos;t cost you twice.
      </>
    ),
  },
  {
    q: "Does it tell me my rank or the cut-off?",
    a: (
      <>
        No. Ranks and cut-offs depend on everyone who sits the exam and on UPSC&apos;s decisions each year. The tracker
        compares you with your own earlier mocks, which is the comparison you can act on.
      </>
    ),
  },
];

export default function MockTestTrackerPage() {
  const totals = SAMPLE_SECTIONS.reduce(
    (t, s) => ({ q: t.q + s.questions, a: t.a + s.attempted, c: t.c + s.correct }),
    { q: 0, a: 0, c: 0 },
  );
  const [polity, environment, history, currentAffairs] = ["Polity", "Environment", "History", "Current affairs"].map(section);
  return (
    <>
      <PageHero
        crumbs={[{ name: page.label, path: page.path }]}
        eyebrow="Free UPSC mock test tracker"
        title="A free UPSC mock test tracker that shows where the marks go"
        intro={
          <>
            <p>
              A mock score tells you how a test went, not what to change. DoOrDie keeps every Prelims and Mains mock you
              take, section by section, and turns them into the numbers that do: accuracy, attempts, the marks negative
              marking cost you, time per section and the trend across mocks.
            </p>
            <p>
              Wrong answers go into a mistake notebook that brings each one back for review until it stops happening.
            </p>
          </>
        }
        cta="cta_mocks"
        shot={SHOTS.mocks}
        shotCaption={SAMPLE_NOTE}
      />

      <Band labelledBy="log-title">
        <Container>
          <SectionHeading
            id="log-title"
            eyebrow="Logging a mock"
            title="Two minutes with your result sheet"
            intro="Log the whole paper, or each section for the full analysis. Prelims and Mains are recorded the way they are marked."
          />
          <div className="mt-10">
            <Steps
              steps={[
                {
                  title: "Name it and pick the type",
                  body: "Prelims GS, CSAT, Mains GS, Essay, Optional or a sectional test, with the date and the test series it came from.",
                },
                {
                  title: "Add each section",
                  body: "For Prelims: questions, attempted, correct and minutes spent, per subject. Quick buttons add the usual sections for each paper.",
                },
                {
                  title: "Mains by marks",
                  body: "For Mains, Essay and Optional papers, the marks your evaluator gave out of the maximum, per paper or question set.",
                },
                {
                  title: "Save, and it's analysed",
                  body: "The mock joins your charts straight away, and the dashboard and the Study Coach take it into account.",
                },
              ]}
            />
          </div>
        </Container>
      </Band>

      <Band tone="raised" labelledBy="analysis-title">
        <Container>
          <SectionHeading
            id="analysis-title"
            eyebrow="Mock analytics"
            title="The numbers behind the score"
            intro="Each type of test is charted on its own, so a hard sectional never drags down your Prelims GS trend."
          />
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FeatureCard icon={TrendingUp} title="Score trend">
              Latest, average and best scores, a chart across mocks with a moving average, and a projection from recent
              form.
            </FeatureCard>
            <FeatureCard icon={Gauge} title="Accuracy and attempts">
              Correct answers as a share of attempts, beside how many you attempted, so you can tell a knowledge gap from
              a guessing habit.
            </FeatureCard>
            <FeatureCard icon={MinusCircle} title="Cost of negative marking">
              The marks wrong answers took away in each mock, and the average, so you can see whether attempt discipline
              is improving.
            </FeatureCard>
            <FeatureCard icon={Layers} title="Section by section">
              Accuracy and attempts for every subject, so you know which section cost the marks and which carried you.
            </FeatureCard>
            <FeatureCard icon={Clock} title="Time per section">
              Average minutes per section beside its accuracy, so a section that takes long and scores low stands out
              before the next paper.
            </FeatureCard>
            <FeatureCard icon={ListChecks} title="What moved the score">
              A plain-language note on what changed since the last mock, and suggestions worked out by fixed rules from
              your own numbers, not by an AI model.
            </FeatureCard>
          </div>
        </Container>
      </Band>

      <Band labelledBy="example-title">
        <Container className="max-w-3xl">
          <SectionHeading
            id="example-title"
            eyebrow="An example"
            title="Reading one mock the way the tracker does"
            intro="A made-up Prelims GS mock: 100 questions, logged in seven sections."
          />
          <Prose className="mt-6">
            <TableWrap>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Section</th>
                    <th scope="col">Questions</th>
                    <th scope="col">Attempted</th>
                    <th scope="col">Correct</th>
                    <th scope="col">Accuracy</th>
                  </tr>
                </thead>
                <tbody>
                  {SAMPLE_SECTIONS.map((s) => (
                    <tr key={s.name}>
                      <td>{s.name}</td>
                      <td>{s.questions}</td>
                      <td>{s.attempted}</td>
                      <td>{s.correct}</td>
                      <td>{pct(s.correct, s.attempted)}%</td>
                    </tr>
                  ))}
                  <tr>
                    <td>
                      <strong>Whole paper</strong>
                    </td>
                    <td>{totals.q}</td>
                    <td>{totals.a}</td>
                    <td>{totals.c}</td>
                    <td>{pct(totals.c, totals.a)}%</td>
                  </tr>
                </tbody>
              </table>
            </TableWrap>
            <p>
              The total, {totals.c} right out of {totals.a} attempts, hides three different stories. Polity is strong:{" "}
              {polity.attempted} of {polity.questions} questions attempted, {pct(polity.correct, polity.attempted)} per
              cent of them right. Environment and current affairs are the opposite: plenty of attempts, about half or fewer
              correct, and {wrongOf(environment) + wrongOf(currentAffairs)} of the paper&apos;s {totals.a - totals.c} wrong
              answers between them, the largest share of the marks lost to negative marking. History&apos;s accuracy is
              fair ({pct(history.correct, history.attempted)} per cent), but it has the most questions left blank,{" "}
              {history.questions - history.attempted} of {history.questions}, which points to topics not yet covered rather
              than to guessing.
            </p>
            <p>
              Those are three different fixes: keep Polity on its revision schedule, cut blind attempts and revise
              Environment and current affairs before the next mock, and cover the missing History topics. Logged section
              by section over several mocks, the tracker shows whether each fix worked. Our guide to{" "}
              <Link href={postPath("how-to-analyse-upsc-mock-test")}>analysing a UPSC mock test</Link> walks through the
              method step by step.
            </p>
          </Prose>
        </Container>
      </Band>

      <Band tone="raised" labelledBy="mistakes">
        <Container>
          <div className="grid items-start gap-10 lg:grid-cols-[1fr_1.1fr]">
            <div>
              <SectionHeading
                id="mistakes"
                eyebrow="Mistake notebook"
                title="Every wrong answer, kept and brought back"
                intro="A mock's most useful output is its list of mistakes. The mistake tracker keeps them where you'll see them again."
              />
              <CheckList
                className="mt-6"
                items={[
                  "Record the question, your answer, the correct answer, an explanation and where it came from.",
                  "Tag it with one of six error types: conceptual, factual, guessing, revision failure, time pressure or careless.",
                  "It comes back for review at growing gaps while you keep getting it right, and tomorrow if you don't.",
                  "Three correct reviews in a row and it is marked mastered.",
                  "Recurring mistakes are grouped by topic, and a grid shows which error types hit which subjects.",
                ]}
              />
              <p className="mt-6 text-sm text-paper/65">
                The review schedule is the same spaced repetition the{" "}
                <Link href={PAGES.revision.path} className="font-semibold text-accent hover:underline">
                  revision tracker
                </Link>{" "}
                uses for syllabus topics. Our guide on{" "}
                <Link href={postPath("upsc-mistake-notebook")} className="font-semibold text-accent hover:underline">
                  keeping a UPSC mistake notebook
                </Link>{" "}
                covers the method, on paper or in an app.
              </p>
            </div>
            <Screenshot {...SHOTS.mistakes} sizes="(min-width: 1024px) 600px, 100vw" caption={SAMPLE_NOTE} />
          </div>
        </Container>
      </Band>

      <Band labelledBy="why-title">
        <Container className="max-w-3xl">
          <SectionHeading id="why-title" eyebrow="Why track mocks" title="One mock is noise. Ten are a pattern." />
          <Prose className="mt-6">
            <p>
              Test series vary from paper to paper, and a hard set of questions in your strongest subject can move a score
              by twenty marks. That is why a single result is a poor guide, and why most aspirants who take mocks
              seriously keep a record of them: in a notebook, a spreadsheet or a tracker.
            </p>
            <p>
              What a record adds is comparison. With several mocks side by side you can see whether accuracy is rising
              while attempts hold steady, whether the marks lost to negative marking are falling, and whether a weak
              section is getting better or only being avoided. Those trends, more than any one score, say whether the
              preparation between mocks is working.
            </p>
          </Prose>
          <div className="mt-10">
            <Limits
              items={[
                "Results are typed in by you; nothing is imported from test series or answer keys.",
                "It doesn't hold question papers or explanations. Bring your own from your test series.",
                "Mains answers are not evaluated. You log the marks your evaluator gives.",
                "It doesn't predict your rank, your marks in the real exam or the cut-off.",
              ]}
            />
          </div>
        </Container>
      </Band>

      <Band tone="raised" labelledBy="faq-title">
        <Container className="max-w-3xl">
          <SectionHeading id="faq-title" eyebrow="Questions" title="Mock test tracker questions" />
          <div className="mt-8">
            <Faq items={FAQS} />
          </div>
          <RelatedLinks
            title="Related"
            links={[
              { href: PAGES.negativeMarking.path, label: "Negative marking calculator", description: "Score one Prelims paper by hand, with the exact one-third rule." },
              { href: postPath("how-to-analyse-upsc-mock-test"), label: "How to analyse a UPSC mock test", description: "Accuracy, attempts, guessing and error types, step by step." },
              { href: PAGES.revision.path, label: "UPSC revision tracker", description: "Spaced repetition for the topics your mocks expose." },
              { href: PAGES.progress.path, label: "UPSC progress tracker", description: "Mocks beside hours, syllabus coverage and weekly reviews." },
            ]}
          />
        </Container>
      </Band>

      <TestimonialStrip placement="feature" feature="mocks" />

      <CtaBanner
        title="Log your next mock properly"
        body="Create a free account, add your last mock section by section, and see where its marks went. Your data stays private to your account."
        track="cta_mocks_footer"
        secondary={{ href: PAGES.demo.path, label: "Try the demo first", track: "cta_mocks_demo" }}
      />
    </>
  );
}

