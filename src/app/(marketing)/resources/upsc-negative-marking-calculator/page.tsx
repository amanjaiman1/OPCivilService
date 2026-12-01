import Link from "next/link";
import { pageMetadata } from "@/lib/seo/metadata";
import { PAGES } from "@/lib/seo/pages";
import { PageHero } from "@/components/marketing/page-hero";
import { Band, Container, CtaBanner, Faq, RelatedLinks, SectionHeading, type FaqItem } from "@/components/marketing/ui";
import { Callout, Prose, TableWrap } from "@/components/marketing/prose";
import { NegativeMarkingCalculator } from "@/components/marketing/tools/negative-marking-calculator";
import { PRELIMS_PAPERS, formatMarks, penaltyPerWrong, scorePaper, type Paper } from "@/lib/negative-marking";
import { postPath } from "@/content/blog";

const page = PAGES.negativeMarking;
export const metadata = pageMetadata(page);

/** Worked on the server, so the method reads the same with or without JavaScript. */
function example(paper: Paper, correct: number, wrong: number) {
  const r = scorePaper(paper, correct, wrong);
  if (!r.ok) throw new Error(r.error);
  return { paper, correct, wrong, ...r.score };
}

const FAQS: FaqItem[] = [
  {
    q: "Is it 0.66 or 0.67 marks for a wrong answer in GS?",
    a: (
      <>
        UPSC&apos;s rule is a third of the question&apos;s marks, which is two-thirds of a mark in GS Paper I (0.666…)
        and five-sixths of a mark in CSAT (0.833…). Many sites round these to 0.66 and 0.83. This calculator uses the
        exact third and rounds only the result, so 30 wrong answers cost exactly 20 marks. The mock tracker inside
        DoOrDie currently rounds to 0.66 and 0.83 per wrong answer, so its totals can be a few tenths of a mark lower
        than this calculator&apos;s for the same answers.
      </>
    ),
  },
  {
    q: "Does leaving a question blank cost marks?",
    a: <>No. Only wrong answers are penalised. A blank costs nothing, which is why the blank count is worth a look after every mock.</>,
  },
  {
    q: "What if I mark two options for one question?",
    a: (
      <>
        It counts as a wrong answer, with the same one-third penalty, even if one of the options is right. That is the
        rule in UPSC&apos;s examination notice.
      </>
    ),
  },
  {
    q: "Does my CSAT score count towards the Prelims cut-off?",
    a: (
      <>
        No. CSAT (Paper II) is qualifying: you need at least 33 per cent of its 200 marks, that is 66 marks. Your Prelims
        merit is decided by GS Paper I. The calculator shows whether a CSAT score clears 66.
      </>
    ),
  },
  {
    q: "Can it predict whether I'll clear the cut-off?",
    a: (
      <>
        No. The GS cut-off is set by UPSC each year from the whole field of candidates, so no calculator can know it in
        advance. Use your net score to compare your own mocks over time, and look at accuracy and attempts as well as
        the total.
      </>
    ),
  },
  {
    q: "What if UPSC changes the marks for a particular paper?",
    a: (
      <>
        This calculator uses the standard scheme in the notice. If UPSC adjusts a paper, for example after dropping a
        question, its final answer key and result notice decide the real marks. Check{" "}
        <a href="https://upsc.gov.in" rel="noopener" className="font-semibold text-accent hover:underline">
          upsc.gov.in
        </a>{" "}
        for the current notice.
      </>
    ),
  },
];

export default function NegativeMarkingCalculatorPage() {
  const gs = example(PRELIMS_PAPERS.gs, 52, 30);
  const csat = example(PRELIMS_PAPERS.csat, 28, 9);
  const papers = [PRELIMS_PAPERS.gs, PRELIMS_PAPERS.csat];

  return (
    <>
      <PageHero
        crumbs={[
          { name: PAGES.resources.label, path: PAGES.resources.path },
          { name: page.label, path: page.path },
        ]}
        eyebrow="Free tool"
        title="UPSC negative marking calculator"
        intro={
          <p>
            Enter how many questions you got right and wrong in UPSC Prelims GS Paper I or CSAT, and see your net score,
            the marks negative marking took away, your accuracy and, for CSAT, whether you clear the 33 per cent
            qualifying mark. It runs in your browser, with no sign-up, and nothing is stored.
          </p>
        }
      />

      <Band className="pt-0 sm:pt-0">
        <Container>
          <NegativeMarkingCalculator />
        </Container>
      </Band>

      <Band tone="raised" labelledBy="rule-title">
        <Container className="max-w-3xl">
          <SectionHeading id="rule-title" eyebrow="The rule" title="How negative marking works in UPSC Prelims" />
          <Prose className="mt-6">
            <p>
              The Civil Services Preliminary Examination has two objective papers. For every question answered wrongly,
              one-third of the marks assigned to that question is deducted. Marking more than one option counts as a
              wrong answer. A question left blank is not penalised. CSAT is qualifying at 33 per cent; the Prelims merit
              list is drawn from GS Paper I.
            </p>
            <TableWrap>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Paper</th>
                    <th scope="col">Questions</th>
                    <th scope="col">Right answer</th>
                    <th scope="col">Wrong answer</th>
                    <th scope="col">Blank</th>
                  </tr>
                </thead>
                <tbody>
                  {papers.map((p) => (
                    <tr key={p.id}>
                      <td>{p.label}</td>
                      <td>
                        {p.questions} ({p.maxMarks} marks)
                      </td>
                      <td>+{formatMarks(p.marksPerQuestion)}</td>
                      <td>
                        −{p.penaltyFraction} (about {formatMarks(penaltyPerWrong(p))}), a third of {formatMarks(p.marksPerQuestion)}
                      </td>
                      <td>0</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
            <p>
              The rules come from the examination notice UPSC publishes each year on{" "}
              <a href="https://upsc.gov.in" rel="noopener">
                upsc.gov.in
              </a>{" "}
              (Appendix I, the plan of examination). Read the current notice before relying on them: UPSC can change its
              scheme, and most test series copy it, but check that yours does before comparing scores.
            </p>
          </Prose>
        </Container>
      </Band>

      <Band labelledBy="examples-title">
        <Container className="max-w-3xl">
          <SectionHeading id="examples-title" eyebrow="Worked examples" title="Two mocks, scored by hand" />
          <Prose className="mt-6">
            <h3>GS Paper I: {gs.correct} right, {gs.wrong} wrong</h3>
            <p>
              {gs.correct} right answers earn {gs.correct} × {formatMarks(gs.paper.marksPerQuestion)} ={" "}
              {formatMarks(gs.positive)} marks. {gs.wrong} wrong answers cost {gs.wrong} × {gs.paper.penaltyFraction} ={" "}
              {formatMarks(gs.penalty)} marks. The net score is{" "}
              <strong>{formatMarks(gs.net)}</strong> out of {gs.paper.maxMarks}, from {gs.attempted} attempts with{" "}
              {Math.round(gs.accuracy ?? 0)} per cent accuracy and {gs.unattempted} questions left blank.
            </p>
            <p>
              Put another way, the {gs.wrong} wrong answers wiped out {formatMarks(gs.correctAnswersLost)} right ones:
              every three wrong answers cancel one right answer. Whether those attempts were worth it depends on how many
              were blind guesses and how many were educated ones, which our guide to{" "}
              <Link href={postPath("how-to-analyse-upsc-mock-test")}>analysing a UPSC mock test</Link> works through.
            </p>
            <h3>CSAT: {csat.correct} right, {csat.wrong} wrong</h3>
            <p>
              {csat.correct} × {formatMarks(csat.paper.marksPerQuestion)} = {formatMarks(csat.positive)}, minus{" "}
              {csat.wrong} × {csat.paper.penaltyFraction} = {formatMarks(csat.penalty)}, gives{" "}
              <strong>{formatMarks(csat.net)}</strong>. That is {formatMarks((csat.qualifyingMarks ?? 66) - csat.net)} marks short
              of the 66 needed to qualify. Three of those wrong answers left blank instead would have scored{" "}
              {formatMarks(csat.net + 3 * penaltyPerWrong(csat.paper))}, still short; it is the correct answers that
              carry a CSAT paper over the line.
            </p>
          </Prose>
          <div className="mt-8">
          <Callout title="Use it on every mock, not just the real exam">
            <p>
              One net score says little. Logged after each mock, the same numbers show whether accuracy is rising and
              whether negative marking is costing you less over time. The{" "}
              <Link href={PAGES.mocks.path} className="font-semibold text-accent hover:underline">
                DoOrDie mock test tracker
              </Link>{" "}
              keeps them for you, section by section.
            </p>
          </Callout>
          </div>
        </Container>
      </Band>

      <Band tone="raised" labelledBy="faq-title">
        <Container className="max-w-3xl">
          <SectionHeading id="faq-title" eyebrow="Questions" title="Negative marking questions" />
          <div className="mt-8">
            <Faq items={FAQS} />
          </div>
          <RelatedLinks
            title="Related"
            links={[
              { href: PAGES.mocks.path, label: "UPSC mock test tracker", description: "Every mock's score, accuracy and negative marking, over time." },
              { href: postPath("how-to-analyse-upsc-mock-test"), label: "How to analyse a UPSC mock test", description: "Accuracy, attempts, guessing and error types, step by step." },
              { href: PAGES.countdown.path, label: "Prelims 2027 countdown", description: "Days left and the study hours they hold." },
              { href: PAGES.weeklyReview.path, label: "Weekly review template", description: "Note each week's mocks and mistakes on one page." },
            ]}
          />
        </Container>
      </Band>

      <CtaBanner
        title="Track every mock, not just one"
        body="DoOrDie logs each mock section by section, charts your score and accuracy, totals what negative marking cost you, and brings your mistakes back for review. Free, private to your account."
        track="cta_negative_marking_calculator"
        secondary={{ href: PAGES.mocks.path, label: "See the mock test tracker" }}
      />
    </>
  );
}
