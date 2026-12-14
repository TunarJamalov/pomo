import Link from "next/link";

export type SiteLang = "en" | "az";

/** EN / AZ switch shown on top of the pages that have an Azerbaijani version (pricing and the legal pages). */
export default function LangSwitch({ current, en, az }: { current: SiteLang; en: string; az: string }) {
  const item = (code: SiteLang, href: string, label: string) =>
    current === code ? (
      <span aria-current="page" className="text-[var(--site-fg)]">{label}</span>
    ) : (
      <Link href={href} hrefLang={code} lang={code} className="transition-colors hover:text-[var(--site-fg)]">
        {label}
      </Link>
    );

  return (
    <nav aria-label={current === "az" ? "Dil" : "Language"} className="mb-6 flex items-center gap-2 font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--site-subtle)]">
      {item("en", en, "English")}
      <span aria-hidden>/</span>
      {item("az", az, "Azərbaycanca")}
    </nav>
  );
}
