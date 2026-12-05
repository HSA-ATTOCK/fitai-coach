import type { Metadata } from "next";
import Link from "next/link";

import { CONTACT_EMAIL, LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "What FitAI Coach collects, why, who helps run it, and your choices.",
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro="FitAI Coach helps you track food, workouts, water and weight, with an AI assistant. This page explains, in plain words, what we collect, why, who helps us run the app, and what you can do about it. We do not sell your data and we do not show ads."
    >
      <section>
        <h2>What we collect</h2>
        <ul>
          <li><strong>Account:</strong> your name, email address and password. The password is stored only in scrambled (hashed) form by our login provider.</li>
          <li><strong>Profile and health details:</strong> age, height, weight, target weight, goal, daily activity, workout days, dietary preference and, if you choose to give it, the sex used for calorie estimates. Your daily targets come from these.</li>
          <li><strong>What you log:</strong> meals and their ingredients and nutrition, saved meals and recipes, water, weight, body measurements, activities, workouts with their sets, saved workout plans, and your weekly check-ins.</li>
          <li><strong>Progress photos:</strong> if you add them, they are made smaller on your device and stored in private storage that only your account can open. They are never sent to the AI. Deleting the measurement or your account deletes them.</li>
          <li><strong>Barcodes:</strong> when you scan a packet, only its barcode number is sent to Open Food Facts to look up the product. Nothing about you is sent with it.</li>
          <li><strong>Reminders:</strong> if you turn them on, we keep your reminder choices, your time zone, and the address your browser gives us for sending notifications to that phone. Turning reminders off or logging out on that phone removes it.</li>
          <li><strong>What the coach remembers:</strong> short notes the AI coach saves from your chats so its answers fit you, such as an injury, foods you dislike, your schedule or your equipment. The chat tells you each time it saves one, and you can see, change or delete them all under Profile, &ldquo;What FitAI remembers&rdquo;.</li>
          <li><strong>Voice messages:</strong> recorded only while you hold the microphone on, sent to the AI to be written down as text, and then thrown away. We do not store the recording.</li>
          <li><strong>Form check videos:</strong> the video stays on your device. Only a few small still pictures taken from it are sent to the AI for tips, and then thrown away. We do not store the video or the pictures.</li>
          <li><strong>Setup conversation:</strong> your answers and messages from the first setup.</li>
          <li><strong>Chat messages:</strong> kept in your browser tab only, and removed when you close it or log out. We do not store them on our servers.</li>
          <li><strong>Meal photos:</strong> made smaller on your device, sent for analysis, and then thrown away. We do not store them.</li>
          <li><strong>Two-factor authentication:</strong> if you turn it on, our login provider keeps the secret for your authenticator app.</li>
          <li><strong>Error reports:</strong> when something goes wrong, we save the error, the page, your browser and device type, and your account, so that we can fix it. These are deleted after 90 days.</li>
          <li><strong>AI usage counts:</strong> how often you used each AI feature, to keep within fair limits. These are deleted after a day.</li>
        </ul>
      </section>

      <section>
        <h2>Why we use it</h2>
        <ul>
          <li>To run the app: show your records, calculate your targets and progress, and make workout plans.</li>
          <li>To give AI answers, nutrition estimates and plans that fit you.</li>
          <li>To keep your account secure and the service working, and to fix errors.</li>
          <li>To send account emails, such as confirming your address or resetting your password.</li>
          <li>To send the reminders you turned on, and only when something is still to do.</li>
        </ul>
        <p>Your health details are used only for these purposes, because you chose to give them to the app.</p>
      </section>

      <section>
        <h2>Who helps us run the app</h2>
        <ul>
          <li><strong>Supabase</strong> stores the database and runs the login, on servers in Tokyo, Japan.</li>
          <li><strong>Vercel</strong> hosts the website and its server code.</li>
          <li><strong>Google (Gemini API)</strong> receives what you send to an AI feature: chat messages with the notes the coach remembers about you, voice messages, still pictures from form check videos, meal photos with your notes, setup answers, the details used to make a workout plan, recipe ingredients, and a summary of your week for the weekly check-in, together with the profile details needed for a good answer. Google&apos;s terms for the Gemini API apply. Depending on our Google plan, Google may use this content to improve its services, so do not send anything to the AI that you want to keep private.</li>
          <li><strong>Google (Gmail)</strong> sends the app&apos;s emails.</li>
          <li><strong>Open Food Facts</strong>, a free food database, receives the barcode numbers you scan. Your browser contacts it directly.</li>
          <li><strong>Your browser&apos;s push service</strong> (for example Google for Chrome and Android, Apple for Safari and iPhone, Mozilla for Firefox) delivers reminders to your phone. Reminders are encrypted so that only your phone can read them.</li>
          <li><strong>Have I Been Pwned</strong> checks whether a new password appeared in a data leak. It receives only the first 5 characters of the password&apos;s hash, never the password.</li>
        </ul>
        <p>Your data may be processed in countries other than yours. We share it with nobody else, except when the law requires it.</p>
      </section>

      <section>
        <h2>Cookies and storage on your device</h2>
        <p>
          We use only the cookies needed to keep you logged in and to remember
          that you finished the setup. There are no advertising or tracking
          cookies. To work offline, the app also keeps a copy of your records,
          your workout in progress and entries waiting to be sent in your
          browser&apos;s storage. Logging out or deleting your account removes them
          from that device.
        </p>
      </section>

      <section>
        <h2>How long we keep it</h2>
        <p>
          Your account and records stay until you delete them or your account.
          Error reports are kept for 90 days and AI usage counts for a day.
          Copies in our providers&apos; backups disappear as those backups expire.
        </p>
      </section>

      <section>
        <h2>Your choices and rights</h2>
        <ul>
          <li><strong>See and download</strong> your data: Profile, then <Link href="/profile">Export my data</Link>.</li>
          <li><strong>Correct</strong> it: change your profile, edit or remove any entry.</li>
          <li><strong>Delete</strong> everything: Profile, then <Link href="/profile">Delete my account</Link>. This removes your account and all its data at once.</li>
          <li><strong>Ask</strong> us anything, or make a request we cannot handle in the app, at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Depending on where you live, you may also complain to your data protection authority.</li>
        </ul>
      </section>

      <section>
        <h2>Security</h2>
        <p>
          Connections are encrypted, every account can only reach its own data,
          and you can turn on two-factor authentication. No system is perfectly
          secure, so please use a strong password you use nowhere else.
        </p>
      </section>

      <section>
        <h2>Adults only</h2>
        <p>FitAI Coach is for people aged 18 and over. We do not knowingly collect data from children.</p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>
          When we change this policy, we update the date at the top. If a change
          is important, we will tell you in the app or by email.
        </p>
      </section>
    </LegalPage>
  );
}
