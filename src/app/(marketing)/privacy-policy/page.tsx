import Link from "next/link";
import { pageMetadata } from "@/lib/seo/metadata";
import { PAGES } from "@/lib/seo/pages";
import { PageHero } from "@/components/marketing/page-hero";
import { Band, Container } from "@/components/marketing/ui";
import { Prose } from "@/components/marketing/prose";
import { CookieSettingsButton } from "@/components/marketing/cookie-consent";
import { longDate } from "@/content/upsc-calendar";

const page = PAGES.privacy;
export const metadata = pageMetadata(page);

export default function PrivacyPolicyPage() {
  return (
    <>
      <PageHero
        crumbs={[{ name: page.label, path: page.path }]}
        eyebrow="Legal"
        title="Privacy policy"
        intro={
          <p>
            What DoOrDie collects, why, where it is kept, who helps us process it, and how you can download or delete it.
            Last updated <time dateTime={page.updated}>{longDate(page.updated)}</time>.
          </p>
        }
      />
      <Band className="pt-0 sm:pt-0">
        <Container className="max-w-3xl">
          <Prose>
            <h2 id="summary">The short version</h2>
            <ul>
              <li>Your preparation data is private to your account. Other users can never see it.</li>
              <li>We use it only to run DoOrDie for you. We do not sell it, advertise with it, or share it for marketing.</li>
              <li>You can download all of it, or delete your account and all of it, from Settings at any time.</li>
              <li>
                If a page breaks, the app sends us a crash report with technical details only, never anything you wrote.
                You can switch that off.
              </li>
              <li>Analytics, if it is switched on, only runs on the public pages and only if you agree.</li>
              <li>A review you write appears on the website only if you allow it, and comes down whenever you say so.</li>
              <li>The interactive demo uses made-up data and stores nothing.</li>
            </ul>

            <h2 id="who">Who we are</h2>
            <p>
              DoOrDie (&ldquo;we&rdquo;, &ldquo;us&rdquo;) is an independent web app for organising UPSC
              preparation. This policy covers the DoOrDie website and app. You can reach us through the{" "}
              <Link href={PAGES.contact.path}>contact page</Link>, or with Help &amp; feedback in the app (+ in the dock,
              then Help).
            </p>

            <h2 id="collect">What we collect</h2>
            <h3>Your account</h3>
            <p>
              Your name, email address and password when you sign up. Passwords are handled by our authentication
              provider and stored only in hashed form; we never see them.
            </p>
            <h3>Your preparation data</h3>
            <p>
              Whatever you choose to enter: your profile (target exam, exam date, attempt, optional subject, daily hours
              target, time zone), journal entries and the files you attach to them, study hours, syllabus progress,
              revisions, mock tests, mistakes, goals, habits and the corrections you make to them, your Roadmap plans,
              Performance Reviews, your Personal Diary, books, current affairs notes, and life dashboard entries such as
              sleep, exercise, screen time and weight. It also includes the Study Coach&apos;s history (below) and your
              appearance, notification and crash report settings. It is stored as one record that belongs to your account;
              attached files are stored separately, in private storage only your account can open.
            </p>
            <h3>The Study Coach</h3>
            <p>
              The coach works out its suggestions and answers with fixed rules, from your own records, in your browser. No
              AI model or other outside service receives your records or what you ask it. What you type in its Talk tab is
              not saved. The suggestions it made, and what you did with each one, are saved in your account so they follow
              you across devices.
            </p>
            <h3>Notifications</h3>
            <p>
              If you turn on notifications that arrive when the app is closed, we store the subscription your browser
              gives us (an address at your browser&apos;s push service and its keys), your device type, browser
              details and time zone, so reminders arrive at sensible times. We also keep a short log of what was sent, to
              avoid repeats.
            </p>
            <h3>On your device</h3>
            <p>
              The app keeps a copy of your data, your sign-in session and your settings in your browser&apos;s storage,
              so it works offline and loads quickly. When you sign out, the copy on that device is removed once it has
              synced. If there are changes that have not synced yet, you are asked first.
            </p>
            <h3>Crash reports</h3>
            <p>
              If a page fails, the app sends us a crash report: the error message and its technical trace, the
              page&apos;s address without anything after a question mark, your browser&apos;s name and version, the time,
              whether you were online and whether you were signed in. It never includes your account, your name, your email
              address or anything you entered. It is stored in our database, where the people who run DoOrDie read it in
              the admin area; it is not emailed. Reports of the same error on the same page are kept together, with how
              many times it happened. Reports are on unless you switch them off in Help &amp; feedback. On the error
              screen you can also write a note about what happened; it is sent only if you press Send, and it is kept with
              the report, not with your account.
            </p>
            <h3>Messages you send us</h3>
            <p>
              If you write to us with the Help &amp; feedback button in the app, we store your message, the category you
              picked and your account&apos;s id, so we can look into it and answer you in the app. Your email address is
              not sent with it, and nothing about it is emailed to anyone. Your browser, window size and whether the app is
              installed are included only if you leave &ldquo;Include technical details&rdquo; on. If you attach a
              screenshot, your device makes it smaller and saves it again first, which removes details such as the camera
              and location, and it is kept in private storage that only the team can open. We also keep the status we give
              your message, our answer, and notes the team writes for itself while working on it. You see the status and our
              answer; the notes stay with the team.
            </p>
            <h3>Reviews</h3>
            <p>
              If you write a review of DoOrDie, we store your rating, your answers to its questions, the features you
              chose, and the context you chose to add: your preparation stage, whether you prepare full time or while
              working, a headline, and how your name is shown (your name, your initials, or none). You give two separate
              permissions, and we record when you gave each and which version of their wording you agreed to: that the
              team may read it (needed to send it), and that it may appear on our website (optional). Every time you give
              or take back a permission, that is added to the review&apos;s consent history. When you edit a review, the
              version before your edit is kept with it, so moderators can see what changed.
            </p>
            <p>
              To check that a review comes from real use, the database counts the dates of your records, never what they
              say, and keeps that count with the review: the date of your first record, on how many days you have records,
              and which features those were. From that count, and from your account&apos;s age if you chose to show it, the
              database works out the badges shown with a published review, such as &ldquo;Verified active user&rdquo;. The
              website shows the badges, never the numbers behind them. A review appears on the website only with your
              permission, after a moderator has checked it, under the name you chose, and comes down as soon as you change
              your mind. What you wrote in &ldquo;What should we improve?&rdquo; is never published.
            </p>
            <p>
              Once you can write a review, the app may invite you when you open or return to it. We record the last invitation and your postponement or dismissal so it follows your account across devices.
            </p>
            <h3>The interactive demo</h3>
            <p>
              The demo at <Link href={PAGES.demo.path}>/demo</Link> runs the app with a made-up sample account. While it is
              open, no account is loaded in that browser tab: the sample is held in the tab&apos;s memory and thrown away when
              you leave, and nothing you change in it is stored on your device or sent to us. The tab remembers only that
              the demo is on, and which step of the guide you&apos;re at, until you close it. If you are signed in, your own
              account is not read or changed by the demo.
            </p>
            <h3>Announcements</h3>
            <p>
              When we post an announcement in the app, we record whether you have read or dismissed it, so it doesn&apos;t
              keep coming back, on any of your devices.
            </p>
            <h3>Service usage measurements</h3>
            <p>
              To plan server and storage capacity, authorized administrators can see the size of an account&apos;s synced
              record and attachments, and daily estimates of sync transfer from supported app versions. The measurements
              contain byte counts and request outcomes. They do not include the contents of entries or files.
              Per-account sync measurements are retained for up to 35 days under daily cleanup and are removed with the account.
            </p>
            <h3>Technical logs</h3>
            <p>
              Our hosting and database providers record technical information such as IP addresses, browser type and the
              time of requests, for security and to keep the service running.
            </p>
            <h3 id="analytics">Analytics, only with your consent</h3>
            <p>
              A cookie banner asks before Google Tag Manager loads on the public website. It loads tags for visit
              statistics. If Google Analytics is enabled, it also measures public page visits, button clicks and completed
              sign-ups. These services may use cookies. They run outside your account and receive no preparation data.
              Rejecting them is as easy as accepting them, and nothing loads until you choose.
            </p>
            <p>
              DoOrDie itself sets no cookies. What it needs to work (your sign-in, this choice, your settings and the pages
              kept for offline use) is stored in your browser on your device.
            </p>
            <div className="not-prose my-4">
              <CookieSettingsButton />
            </div>
            <h3 id="videos">Videos from YouTube</h3>
            <p>
              The film on the home page, and any video in an announcement in the app, plays in YouTube&apos;s
              privacy-enhanced player (youtube-nocookie.com). Nothing loads from YouTube until you press play. Pressing
              play connects your browser to YouTube (Google), which may set cookies or store data in your browser and note
              that the video was watched, under{" "}
              <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
                Google&apos;s privacy policy
              </a>
              . DoOrDie sends YouTube nothing about you or your account.
            </p>

            <h2 id="use">How we use it</h2>
            <ul>
              <li>To provide DoOrDie: save your data, sync it across your devices and show you your progress.</li>
              <li>To send account emails, such as confirming your address or resetting your password.</li>
              <li>To send the reminders you have turned on.</li>
              <li>To find and fix crashes, and to read and answer the messages you send us.</li>
              <li>To moderate the reviews you send, and to show the ones you allowed us to publish.</li>
              <li>To stop abuse, such as spam, including by suspending an account.</li>
              <li>To keep the service secure and working.</li>
              <li>If you agreed to analytics, to understand which public pages are useful.</li>
            </ul>
            <p>We do not sell your data, use it for advertising, or share it with other users.</p>

            <h2 id="processors">Who processes it for us</h2>
            <p>We use a small number of service providers to run DoOrDie. They process data on our behalf:</p>
            <ul>
              <li>
                <strong>Supabase:</strong> the database that stores your account and preparation data, and sign-in.
              </li>
              <li>
                <strong>Vercel:</strong> hosting for the website and the app&apos;s server functions.
              </li>
              <li>
                <strong>Resend:</strong> sending account emails, such as confirming your address or resetting your
                password.
              </li>
              <li>
                <strong>Your browser&apos;s push service</strong> (for example Google, Apple, Microsoft or Mozilla):
                delivering notifications, if you turn them on.
              </li>
              <li>
                <strong>Google Tag Manager and Google Analytics:</strong> visit statistics for the public pages, with your consent.
              </li>
            </ul>
            <p>These providers may store or process data outside India.</p>

            <h2 id="access">Who can see your data</h2>
            <p>
              You, through your account. Other users cannot: the database itself only lets each account read its own
              record. As the operator, we can technically access the database to run the service. We do not look at
              account data except to fix a problem, to respond to a request from you, or when the law requires it.
            </p>
            <p>
              The few people who run DoOrDie use an admin area that shows, for each account, its email address, when it
              was created, when it last signed in, whether it has the app open right now and, for its latest visit, when
              it opened the app and when it left (only those times, never what you did), whether its email is
              confirmed, whether it is suspended, and whether it
              has an admin role, together with the reviews and messages you sent us. It never shows your preparation data
              or anything you wrote in the app. An account can be suspended for abuse, such as spam; the reason is
              recorded, and nothing in the account is deleted. Every action in the admin area is written to a permanent
              log of who did what and why, which holds account ids, not what you wrote.
            </p>
            <p>
              The automated reminder service reads a trimmed copy of your data to decide which reminders to send. It
              leaves out your writing: journal reflections, wins, lessons and highlights; the words of your Personal Diary
              (it sees only the dates of entries); what you wrote in Performance Reviews; the questions, answers and
              explanations in your mistake notebook; current affairs summaries; goal and life dashboard notes; and habit
              descriptions. From the Roadmap it receives only each plan&apos;s completed activities (their kind, subject and
              when they were completed), never titles or notes. It receives nothing from the Study Coach and no details of your attached
              files. Names such as a habit&apos;s or a goal&apos;s are included, because reminders mention them.
            </p>

            <h2 id="rights">Your choices</h2>
            <ul>
              <li>
                <strong>See and download your data:</strong> Settings, then Data, then download. You get a file with
                everything in your account.
              </li>
              <li>
                <strong>Correct it:</strong> edit anything directly in the app.
              </li>
              <li>
                <strong>Delete it:</strong> Settings, then Delete account. This permanently deletes your account, your
                preparation data, your attached files, your notification subscriptions, your review, the messages and
                screenshots you sent us, and your announcement read state.
              </li>
              <li>
                <strong>Stop notifications:</strong> turn them off in Settings or in your browser.
              </li>
              <li>
                <strong>Stop crash reports:</strong> switch off &ldquo;Send crash reports automatically&rdquo; in Help
                &amp; feedback (+ in the app&apos;s dock, then Help).
              </li>
              <li>
                <strong>Your review:</strong> in Settings, then Review DoOrDie, take it off the website at any time,
                withdraw it, or delete it entirely, together with its earlier versions and its consent history.
              </li>
              <li>
                <strong>Withdraw analytics consent:</strong> open Cookie settings at the foot of any page (or use the
                button above) and switch Analytics off. Google&apos;s cookies are removed from this site and its tags stop
                loading. You can also clear this site&apos;s data in your browser.
              </li>
            </ul>
            <p>
              We aim to handle personal data in line with India&apos;s Digital Personal Data Protection Act, 2023. If you
              have a question or a complaint about how your data is handled, contact us and we will respond.
            </p>

            <h2 id="retention">How long we keep it</h2>
            <p>
              Your account and preparation data are kept for as long as your account exists, and deleted when you delete
              it. Copies on your own devices stay until you sign out or clear your browser&apos;s data. Your reviews and
              messages are kept until you delete them or your account, and we delete a message if you ask. A crash report
              is deleted 90 days after that error was last reported, or sooner once the problem is fixed. The log of admin actions is kept as a security record; it holds account ids rather than your
              writing, and once an account is deleted its email address no longer appears in it. Our providers may keep
              technical logs and backups for a limited time under their own policies.
            </p>

            <h2 id="security">Security</h2>
            <p>
              Connections are encrypted with HTTPS. The database stops accounts from reading each other&apos;s data,
              passwords are stored hashed, and keys that can bypass those protections are kept on the server only. No
              system is perfectly secure, so please use a strong password that you do not use elsewhere.
            </p>

            <h2 id="children">Children</h2>
            <p>
              DoOrDie is meant for adults preparing for the Civil Services Examination. It is not directed at children
              under 18, and we do not knowingly collect their data.
            </p>

            <h2 id="changes">Changes to this policy</h2>
            <p>
              If we change this policy, we will update the date at the top. If a change significantly affects how your data
              is used, we will tell you in the app or by email before it takes effect.
            </p>
          </Prose>
        </Container>
      </Band>
    </>
  );
}
