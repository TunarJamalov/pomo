import type { Metadata } from "next";
import Link from "next/link";
import Footer from "@/components/Footer";
import LangSwitch from "@/components/site/LangSwitch";
import { AZEDEV_URL, CONTACT_EMAIL, LEGAL_NAME, SUPPORT_SERVER_URL } from "@/lib/links";

export const metadata: Metadata = {
  title: "About us",
  description: "Pomo is a focus and study companion for Discord, made by Azedev in Azerbaijan.",
  alternates: { canonical: "/about", languages: { en: "/about", az: "/az/about" } },
};

export default function AboutPage() {
  return (
    <main className="site min-h-screen">
      <div className="site-container max-w-[760px] pb-24 pt-28 md:pt-36">
        <LangSwitch current="en" en="/about" az="/az/about" />
        <p className="kicker mb-6">Company</p>
        <h1 className="site-heading mb-12 text-[clamp(36px,5vw,56px)]">About us</h1>

        <div className="space-y-10 border-t border-[var(--site-line)] pt-10 text-[15px] leading-relaxed text-[var(--site-muted)] [&_h2]:mb-3 [&_h2]:text-[18px] [&_h2]:font-medium [&_h2]:tracking-[-0.01em] [&_h2]:text-[var(--site-fg)] [&_strong]:text-[var(--site-fg-2)]">
          <section>
            <h2>What Pomo is</h2>
            <p>
              Pomo is a focus and study companion for Discord. It runs Pomodoro timers, solo and with friends, tracks
              study time in voice channels, and turns steady work into streaks, a garden that grows and weekly reports.
              It works in Discord servers, in direct messages, on this website and in the Pomo Focus desktop app.
            </p>
          </section>

          <section>
            <h2>Who makes it</h2>
            <p>
              Pomo is made and operated by <strong>{LEGAL_NAME}</strong>, a software developer based in Azerbaijan (
              <a href={AZEDEV_URL} target="_blank" rel="noreferrer" className="underline underline-offset-4">azedev.com</a>
              ). We build and run the bot, the website and the desktop app ourselves, and we answer support questions
              directly.
            </p>
          </section>

          <section>
            <h2>What we sell</h2>
            <p>
              Pomo is free to use. Two optional plans, Pomo Plus and Pomo Pro, add extra features for people who want
              more; see the <Link href="/pricing" className="underline underline-offset-4">pricing page</Link>. They are
              digital services: there is no physical product and nothing is shipped. Right after a payment, the plan&apos;s
              features unlock in Pomo for your Discord account.
            </p>
            <p className="mt-3">
              Payments are
              processed by Epoint (epoint.az), a payment institution licensed by the Central Bank of the Republic of
              Azerbaijan, and every payment comes with a 14-day money-back guarantee (
              <Link href="/refunds" className="underline underline-offset-4">refund policy</Link>).
            </p>
          </section>

          <section>
            <h2>Get in touch</h2>
            <p>
              Email{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-4">{CONTACT_EMAIL}</a> or ask in our{" "}
              <a href={SUPPORT_SERVER_URL} target="_blank" rel="noreferrer" className="underline underline-offset-4">support server</a>.
              All the ways to reach us are on the <Link href="/contact" className="underline underline-offset-4">contact page</Link>.
            </p>
          </section>
        </div>
      </div>
      <Footer />
    </main>
  );
}
