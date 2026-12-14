import type { Metadata } from "next";
import Link from "next/link";
import Footer from "@/components/Footer";
import LangSwitch from "@/components/site/LangSwitch";
import { CONTACT_ADDRESS, CONTACT_EMAIL, CONTACT_PHONE, LEGAL_NAME, SUPPORT_SERVER_URL } from "@/lib/links";

export const metadata: Metadata = {
  title: "Əlaqə",
  description: "Pomo komandası ilə əlaqə: e-poçt, telefon və Discord dəstək serveri.",
  alternates: { canonical: "/az/contact", languages: { en: "/contact", az: "/az/contact" } },
};

export default function ContactPageAz() {
  const rows: Array<{ label: string; value: React.ReactNode }> = [
    { label: "E-poçt", value: <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-4">{CONTACT_EMAIL}</a> },
    ...(CONTACT_PHONE ? [{ label: "Telefon", value: <a href={`tel:${CONTACT_PHONE.replace(/\s/g, "")}`} className="underline underline-offset-4">{CONTACT_PHONE}</a> }] : []),
    {
      label: "Discord",
      value: <a href={SUPPORT_SERVER_URL} target="_blank" rel="noreferrer" className="underline underline-offset-4">Pomo dəstək serveri</a>,
    },
    { label: "Şirkət", value: `${LEGAL_NAME}, Azərbaycan` },
    ...(CONTACT_ADDRESS ? [{ label: "Ünvan", value: CONTACT_ADDRESS }] : []),
  ];

  return (
    <main className="site min-h-screen" lang="az">
      <div className="site-container max-w-[760px] pb-24 pt-28 md:pt-36">
        <LangSwitch current="az" en="/contact" az="/az/contact" />
        <p className="kicker mb-6">Şirkət</p>
        <h1 className="site-heading mb-12 text-[clamp(36px,5vw,56px)]">Əlaqə</h1>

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
            <strong className="text-[var(--site-fg-2)]">Ödənişlər və pulun qaytarılması.</strong> Discord istifadəçi adınızı
            və ödəniş tarixini göstərməklə bizə e-poçtla yazın. Hər ödənişin pulu 14 gün ərzində qaytarıla bilər; ətraflı:{" "}
            <Link href="/az/refunds" className="underline underline-offset-4">pulun qaytarılması qaydaları</Link>.
          </p>
          <p>
            <strong className="text-[var(--site-fg-2)]">Botla bağlı kömək.</strong> Əmrlər, taymerlər və serverinizin
            ayarları ilə bağlı suallar üçün ən sürətli yol dəstək serveridir.
          </p>
          <p>
            Haqqımızda ətraflı məlumat{" "}
            <Link href="/az/about" className="underline underline-offset-4">haqqımızda səhifəsindədir</Link>; məlumatlarınızı
            necə qoruduğumuz isə{" "}
            <Link href="/az/privacy" className="underline underline-offset-4">məxfilik siyasətində</Link> yazılıb.
          </p>
        </div>
      </div>
      <Footer lang="az" />
    </main>
  );
}
