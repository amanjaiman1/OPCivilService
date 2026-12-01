import Link from "next/link";
import { Callout, TableWrap } from "@/components/marketing/prose";
import { PAGES } from "@/lib/seo/pages";
import { postPath } from "../index";

export const toc = [
  { id: "why", label: "Why a mistake notebook works" },
  { id: "what-to-write", label: "What to write for each mistake" },
  { id: "as-a-question", label: "Turn each mistake into a question" },
  { id: "schedule", label: "Review on a schedule" },
  { id: "patterns", label: "Look for patterns each week" },
  { id: "keep-it-small", label: "Keep it small enough to keep up" },
  { id: "paper-or-app", label: "Paper, spreadsheet or app" },
];

/** Made-up entries, to show the format. The facts in them are correct. */
const EXAMPLES: { question: string; yours: string; right: string; why: string; type: string; sure: string }[] = [
  {
    question: "Which Article of the Constitution abolishes untouchability?",
    yours: "Article 15",
    right: "Article 17",
    why: "Article 15 prohibits discrimination on grounds of religion, race, caste, sex or place of birth; Article 17 abolishes untouchability.",
    type: "Factual",
    sure: "Fairly sure",
  },
  {
    question: "What happens to the money multiplier when the RBI raises the Cash Reserve Ratio?",
    yours: "It rises",
    right: "It falls",
    why: "Banks must keep more of each deposit with the RBI, so less is lent on and re-deposited.",
    type: "Conceptual",
    sure: "Sure",
  },
  {
    question: "A “which of these is NOT correct” question on rivers",
    yours: "Marked a correct statement",
    right: "Statement 3",
    why: "Read it as “which is correct”. Underline NOT before answering.",
    type: "Careless",
    sure: "Sure",
  },
];

export default function Body() {
  return (
    <>
      <p>
        A mock test leaves you with a list of wrong answers. Most aspirants check the answer key, feel bad about a few of
        them, and move on to the next topic. A month later the same kind of question costs them marks again. A mistake
        notebook is the habit that breaks that loop: each wrong answer is written down once, turned into a question, and
        brought back until you get it right without help.
      </p>
      <p>
        This guide covers what to record, how to review it, and how to keep the notebook small enough that you actually
        use it. It works for Prelims mocks, sectional tests and the questions you get wrong while practising previous
        years&apos; papers.
      </p>

      <h2 id="why">Why a mistake notebook works</h2>
      <p>
        Two findings from learning research explain it. The first is that making an error and then getting corrective
        feedback can help you learn, rather than only hurt. In a review of this work,{" "}
        <a href="https://doi.org/10.1146/annurev-psych-010416-044022" rel="noopener">
          Janet Metcalfe (2017)
        </a>{" "}
        describes studies in which errors followed by correction led to good later recall, with the effect strongest for
        answers people had been confident about. She also stresses that the correction matters: feedback that explains
        why the answer was wrong is what makes the error useful.
      </p>
      <p>
        The second is that recalling something strengthens memory more than reading it again (
        <a href="https://doi.org/10.1111/j.1467-9280.2006.01693.x" rel="noopener">
          Roediger and Karpicke, 2006
        </a>
        ). A notebook you reread is a list. A notebook that asks you each question again, before showing the answer, is
        practice. That is the difference this guide is built around.
      </p>
      <p>
        Neither finding promises marks. What they suggest is that the hour after a mock, spent on its mistakes, is worth
        more than an hour of new material, provided the mistakes come back again later.
      </p>

      <h2 id="what-to-write">What to write for each mistake</h2>
      <p>Keep every entry to the same few fields, so writing one takes a minute or two:</p>
      <ul>
        <li>
          <strong>The question,</strong> or a short version of it. Enough to recognise it later; not the whole paper.
        </li>
        <li>
          <strong>Your answer and the right one.</strong>
        </li>
        <li>
          <strong>Why,</strong> in one line: why the right answer is right, and what led you to yours. This is the part
          the research says matters most, and the part most people skip.
        </li>
        <li>
          <strong>The type of error.</strong> Conceptual, factual, guessing, revision failure, time pressure or careless.
          Our guide to{" "}
          <Link href={postPath("how-to-analyse-upsc-mock-test")}>analysing a UPSC mock test</Link> explains each type and
          its fix.
        </li>
        <li>
          <strong>The subject and topic,</strong> so patterns show up, and <strong>the source</strong> (which mock or
          book), so you can find the full question again.
        </li>
        <li>
          <strong>How sure you were.</strong> A confident mistake is worth flagging: it is a gap you didn&apos;t know you
          had.
        </li>
      </ul>
      <p>Three made-up entries, to show the format:</p>
      <TableWrap>
        <table>
          <thead>
            <tr>
              <th scope="col">Question</th>
              <th scope="col">Yours</th>
              <th scope="col">Right</th>
              <th scope="col">Why</th>
              <th scope="col">Type</th>
              <th scope="col">How sure</th>
            </tr>
          </thead>
          <tbody>
            {EXAMPLES.map((e) => (
              <tr key={e.question}>
                <td>{e.question}</td>
                <td>{e.yours}</td>
                <td>{e.right}</td>
                <td>{e.why}</td>
                <td>{e.type}</td>
                <td>{e.sure}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>

      <h2 id="as-a-question">Turn each mistake into a question</h2>
      <p>
        The entry is not finished until it can test you. Rewrite the mistake as a short question with one clear answer,
        and keep the answer out of sight: on the next line, the back of the page or a hidden field. &ldquo;Article 17,
        not 15: abolition of untouchability&rdquo; is a note. &ldquo;Which Article abolishes untouchability, and what does
        Article 15 cover?&rdquo; is a question you can be asked.
      </p>
      <p>
        For a careless error, the question is about the habit rather than the fact: &ldquo;What do I do before answering a
        NOT question?&rdquo; For a time-pressure error, it might be the rule you set for yourself: &ldquo;How long do I give
        a question before marking it for the second round?&rdquo;
      </p>

      <h2 id="schedule">Review on a schedule</h2>
      <p>
        A mistake reviewed once is easy to forget again. Bring each one back at growing gaps: the next day, a few days
        later, then a week or two, then a month. Answer from memory first, then check. Each time you get it right, the
        next gap is longer; each time you get it wrong, it starts again from the next day.
      </p>
      <p>
        When do you stop? A simple rule is three correct reviews in a row, spread over a few weeks. Mark the mistake
        mastered then, and keep it in the notebook for the final revision before the exam. The same idea of growing gaps
        runs through our{" "}
        <Link href={postPath("upsc-revision-schedule-spaced-repetition")}>spaced repetition revision schedule</Link>, and
        the free <Link href={PAGES.revisionCalculator.path}>spaced revision calculator</Link> gives you the dates if you
        keep the notebook on paper.
      </p>
      <Callout title="A review is a test, not a reread">
        <p>
          Cover the answer, answer aloud or on paper, then look. If you find yourself recognising the answer rather than
          recalling it, the question is too easy: rewrite it so it asks for the fact, not for a yes.
        </p>
      </Callout>

      <h2 id="patterns">Look for patterns each week</h2>
      <p>
        Once a week, count the week&apos;s new mistakes by type and by subject. It takes ten minutes and tells you more
        than any single mock. A few patterns and what they usually mean:
      </p>
      <ul>
        <li>
          <strong>Many factual errors in one subject:</strong> the facts aren&apos;t being revised often enough. Put the
          subject&apos;s topics back in your revision queue.
        </li>
        <li>
          <strong>Conceptual errors clustered in one topic:</strong> reading more questions won&apos;t fix it. Go back to
          the source chapter.
        </li>
        <li>
          <strong>Many guessing errors:</strong> your attempt strategy is costing marks. Compare how many blind guesses
          you made with how many paid off; the{" "}
          <Link href={PAGES.negativeMarking.path}>negative marking calculator</Link> shows what wrong answers cost.
        </li>
        <li>
          <strong>Careless errors that keep coming back:</strong> make the habit itself an entry, and review it before
          every mock.
        </li>
      </ul>
      <p>
        Note the one or two patterns that matter in your weekly review, and decide what changes next week. The{" "}
        <Link href={PAGES.weeklyReview.path}>weekly review template</Link> has a line for mistakes by type.
      </p>

      <h2 id="keep-it-small">Keep it small enough to keep up</h2>
      <p>
        A notebook that takes three hours after every mock will be abandoned by the third mock. Some ways to keep it
        light:
      </p>
      <ul>
        <li>
          For the first month, log every wrong answer from full-length mocks, to learn your own patterns. After that, log
          the ones worth relearning: questions you could have got right, and confident mistakes.
        </li>
        <li>Give each mock&apos;s mistakes a fixed time, such as forty-five minutes, the same day or the next.</li>
        <li>Write the &ldquo;why&rdquo; in one line. If it needs a page, the topic needs restudy, not a longer entry.</li>
        <li>Review a few mistakes a day rather than all of them on Sunday.</li>
      </ul>

      <h2 id="paper-or-app">Paper, spreadsheet or app</h2>
      <p>
        Any of them works if the questions come back on time. A paper notebook is quick to write in and easy to carry,
        but the review dates are yours to keep track of. A spreadsheet can sort by subject and type, but needs building,
        and won&apos;t remind you what is due. An app can do the scheduling and the counting for you.
      </p>
      <p>
        The <Link href={`${PAGES.mocks.path}#mistakes`}>mistake notebook in DoOrDie</Link> is built this way: each entry
        keeps the question, both answers, the explanation, the source and one of the six error types; it comes back on a
        growing schedule and is marked mastered after three correct reviews in a row; and recurring mistakes are grouped
        by topic and type. It doesn&apos;t import questions from test series, so you type each one in. It is free, and
        sits beside the <Link href={PAGES.mocks.path}>mock test tracker</Link> that the mistakes come from.
      </p>
      <p>
        Whichever you choose, the routine is the same: write it once, turn it into a question, bring it back until it
        stays, and look at the pattern every week.
      </p>
    </>
  );
}
