import type { Metadata } from "next";
import Link from "next/link";
import Footer from "@/components/Footer";
import LangSwitch from "@/components/site/LangSwitch";
import { CONTACT_ADDRESS, CONTACT_EMAIL, CONTACT_PHONE, LEGAL_NAME, SUPPORT_SERVER_URL } from "@/lib/links";

export const metadata: Metadata = {
  title: "Contact",
  description: "How to reach the Pomo team: email, phone and the Discord support server.",
  alternates: { canonical: "/contact", languages: { en: "/contact", az: "/az/contact" } },
};

export default function ContactPage() {
  const rows: Array<{ label: string; value: React.ReactNode }> = [
    { label: "Email", value: <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-4">{CONTACT_EMAIL}</a> },
    ...(CONTACT_PHONE ? [{ label: "Phone", value: <a href={`tel:${CONTACT_PHONE.replace(/\s/g, "")}`} className="underline underline-offset-4">{CONTACT_PHONE}</a> }] : []),
    {
      label: "Discord",
      value: <a href={SUPPORT_SERVER_URL} target="_blank" rel="noreferrer" className="underline underline-offset-4">Pomo support server</a>,
    },
    { label: "Company", value: `${LEGAL_NAME}, Azerbaijan` },
    ...(CONTACT_ADDRESS ? [{ label: "Address", value: CONTACT_ADDRESS }] : []),
  ];

  return (
    <main className="site min-h-screen">
      <div className="site-container max-w-[760px] pb-24 pt-28 md:pt-36">
        <LangSwitch current="en" en="/contact" az="/az/contact" />
        <p className="kicker mb-6">Company</p>
        <h1 className="site-heading mb-12 text-[clamp(36px,5vw,56px)]">Contact</h1>

        <dl className="divide-y divide-[var(--site-line)] border-y border-[var(--site-line)] text-[15px]">
          {rows.map(row => (
            <div key={row.label} className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
              <dt className="text-[var(--site-muted)]">{row.label}</dt>
              <dd className="text-[var(--site-fg)] sm:text-right">{row.value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-10 space-y-6 text-[15px] leading-relaxed text-[var(--site-muted)]">
          <p>
            <strong className="text-[var(--site-fg-2)]">Payments and refunds.</strong> Write to us by email with your
            Discord username and the date of the payment. Every payment can be refunded within 14 days; see the{" "}
            <Link href="/refunds" className="underline underline-offset-4">refund policy</Link>.
          </p>
          <p>
            <strong className="text-[var(--site-fg-2)]">Help with the bot.</strong> The support server is the quickest
            place for questions about commands, timers and your server&apos;s setup.
          </p>
          <p>
            More about us on the <Link href="/about" className="underline underline-offset-4">about page</Link>; how we handle
            your data is in the <Link href="/privacy" className="underline underline-offset-4">privacy policy</Link>.
          </p>
        </div>
      </div>
      <Footer />
    </main>
  );
}
