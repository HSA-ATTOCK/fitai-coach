import type { Metadata } from "next";
import Link from "next/link";

import { CONTACT_EMAIL, LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Terms of Use",
  description: "The rules for using FitAI Coach.",
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Use"
      intro="These terms are the agreement between you and FitAI Coach. By creating an account or using the app, you accept them. Please read them, especially the part about health."
    >
      <section>
        <h2>Not medical advice</h2>
        <p>
          FitAI Coach is for general fitness and nutrition tracking. It is not a
          doctor, dietitian or personal trainer, and it does not diagnose or
          treat anything. Talk to a doctor before starting a new diet or
          exercise programme, especially if you are pregnant, injured, have a
          medical condition or a history of disordered eating. Stop any exercise
          that causes pain, dizziness or shortness of breath.
        </p>
      </section>

      <section>
        <h2>AI can be wrong</h2>
        <p>
          Calorie and nutrition estimates, meal photo analysis, targets and
          workout plans are made by AI or by formulas. They are estimates and
          can be wrong. Check them before you rely on them, and use your own
          judgement, especially for allergies.
        </p>
      </section>

      <section>
        <h2>Your account</h2>
        <ul>
          <li>You must be 18 or older.</li>
          <li>Give a real email address and keep your password secret. You are responsible for what happens in your account.</li>
          <li>Tell us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> if you think someone else used it.</li>
          <li>You can delete your account at any time in your <Link href="/profile">Profile</Link>.</li>
        </ul>
      </section>

      <section>
        <h2>Fair use</h2>
        <p>Please do not:</p>
        <ul>
          <li>break the law, or harm or harass anyone with the app;</li>
          <li>try to reach other people&apos;s data, get around limits or security, or overload the service;</li>
          <li>use bots or scripts to send requests, or copy the app or its content to run elsewhere.</li>
        </ul>
        <p>The AI features have daily limits so that everyone gets a fair share.</p>
      </section>

      <section>
        <h2>Your content</h2>
        <p>
          What you log stays yours. You let us store and process it only to run
          the app for you, as the <Link href="/privacy">Privacy Policy</Link>{" "}
          explains. The app itself, its design, drawings and text belong to
          FitAI Coach.
        </p>
      </section>

      <section>
        <h2>The service</h2>
        <p>
          We work to keep FitAI Coach running and your data safe, but the app is
          provided as it is, without a guarantee that it is always available or
          free of errors. We may change, add or remove features. Download your
          data from time to time with Export my data if it matters to you.
        </p>
      </section>

      <section>
        <h2>Ending</h2>
        <p>
          You can stop at any time by deleting your account. We may suspend or
          close an account that breaks these terms or puts others at risk, and
          we will tell you why when we can.
        </p>
      </section>

      <section>
        <h2>Liability</h2>
        <p>
          As far as the law allows, FitAI Coach is not liable for indirect
          losses, or for injury or loss that comes from following estimates,
          targets or plans without checking them. Nothing in these terms limits
          rights that the law does not let us limit.
        </p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>
          When we change these terms, we update the date at the top and tell you
          about important changes. If you keep using the app after that, the new
          terms apply.
        </p>
      </section>
    </LegalPage>
  );
}
