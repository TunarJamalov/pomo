import Image from "next/image";
import Link from "next/link";
import { TimerRuler } from "@/components/site/TimerDial";
import {
  AZEDEV_URL,
  BOT_INVITE_URL,
  GITHUB_URL,
  SUPPORT_SERVER_URL,
  TIKTOK_URL,
  TOPGG_URL,
  USER_INSTALL_URL,
} from "@/lib/links";

type Column = { title: string; links: Array<{ label: string; href: string; external?: boolean }> };

const COLUMNS: Column[] = [
  {
    title: "Product",
    links: [
      { label: "Add to a server", href: BOT_INVITE_URL, external: true },
      { label: "Add to my apps", href: USER_INSTALL_URL, external: true },
      { label: "Desktop app", href: "/desktop" },
      { label: "Dashboard", href: "/dashboard" },
    ],
  },
  {
    title: "Guide",
    links: [
      { label: "Getting started", href: "/tutorials/getting-started" },
      { label: "Commands", href: "/tutorials/commands" },
      { label: "Team sessions", href: "/tutorials/team-sessions" },
      { label: "Pets & market", href: "/tutorials/pets-market" },
    ],
  },
  {
    title: "Community",
    links: [
      { label: "Support server", href: SUPPORT_SERVER_URL, external: true },
      { label: "Top.gg", href: TOPGG_URL, external: true },
      { label: "GitHub", href: GITHUB_URL, external: true },
      { label: "TikTok", href: TIKTOK_URL, external: true },
      { label: "Pomo Pro", href: "/pricing" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "About us", href: "/about" },
      { label: "Contact", href: "/contact" },
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/terms" },
      { label: "Refunds", href: "/refunds" },
      { label: "Azərbaycanca", href: "/az/about" },
    ],
  },
];

// The Azerbaijani pages (/az/...) link to each other; the guides are English only
const COLUMNS_AZ: Column[] = [
  {
    title: "Məhsul",
    links: [
      { label: "Serverə əlavə et", href: BOT_INVITE_URL, external: true },
      { label: "Hesabıma əlavə et", href: USER_INSTALL_URL, external: true },
      { label: "Masaüstü tətbiq", href: "/desktop" },
      { label: "Panel", href: "/dashboard" },
    ],
  },
  {
    title: "Bələdçi (EN)",
    links: [
      { label: "Başlanğıc", href: "/tutorials/getting-started" },
      { label: "Əmrlər", href: "/tutorials/commands" },
      { label: "Komanda sessiyaları", href: "/tutorials/team-sessions" },
      { label: "Ev heyvanları və bazar", href: "/tutorials/pets-market" },
    ],
  },
  {
    title: "İcma",
    links: [
      { label: "Dəstək serveri", href: SUPPORT_SERVER_URL, external: true },
      { label: "Top.gg", href: TOPGG_URL, external: true },
      { label: "GitHub", href: GITHUB_URL, external: true },
      { label: "TikTok", href: TIKTOK_URL, external: true },
      { label: "Qiymətlər", href: "/az/pricing" },
    ],
  },
  {
    title: "Hüquqi",
    links: [
      { label: "Haqqımızda", href: "/az/about" },
      { label: "Əlaqə", href: "/az/contact" },
      { label: "Məxfilik", href: "/az/privacy" },
      { label: "Şərtlər", href: "/az/terms" },
      { label: "Pulun qaytarılması", href: "/az/refunds" },
      { label: "English", href: "/about" },
    ],
  },
];

const TEXT = {
  en: {
    tagline: "The Pomodoro and study bot for Discord. Focus together, one timer at a time.",
    add: "Add to Discord",
    project: ["An", "project"],
    openSource: "Open source",
    notAffiliated: "Not affiliated with Discord Inc.",
  },
  az: {
    tagline: "Discord üçün Pomodoro və oxu botu. Birlikdə fokuslanın, hər dəfə bir taymerlə.",
    add: "Discord-a əlavə et",
    project: ["", "layihəsi"],
    openSource: "Açıq mənbə",
    notAffiliated: "Discord Inc. ilə əlaqəli deyil.",
  },
} as const;

export default function Footer({ lang = "en" }: { lang?: "en" | "az" }) {
  const columns = lang === "az" ? COLUMNS_AZ : COLUMNS;
  const text = TEXT[lang];
  return (
    <footer className="site">
      <TimerRuler className="opacity-60" />
      <div className="site-container grid gap-12 pb-10 pt-12 md:grid-cols-[1.3fr_2fr]">
        <div>
          <Link href="/" className="flex items-center gap-2.5">
            <span className="h-9 w-9 overflow-hidden rounded-full">
              <Image src="/logo.png" alt="" width={36} height={36} className="h-full w-full scale-[1.55] object-cover" />
            </span>
            <span className="font-[family-name:var(--font-display-face)] text-[20px] font-bold tracking-[-0.02em] text-[var(--site-fg)]">
              Pomo
            </span>
          </Link>
          <p className="mt-4 max-w-[300px] text-[15px] leading-relaxed text-[var(--site-muted)]">
            {text.tagline}
          </p>
          <a href={BOT_INVITE_URL} className="btn btn-tomato mt-6 h-10 px-4 text-[14px]">
            {text.add}
          </a>
        </div>

        <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          {columns.map((column) => (
            <div key={column.title}>
              <p className="text-[13px] font-bold text-[var(--site-fg)]">{column.title}</p>
              <ul className="mt-4 space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      target={link.external ? "_blank" : undefined}
                      rel={link.external ? "noopener noreferrer" : undefined}
                      className="text-[14px] text-[var(--site-muted)] transition-colors hover:text-[var(--site-fg)]"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="site-container flex flex-col gap-2 border-t border-[var(--site-line)] py-6 text-[13px] text-[var(--site-subtle)] sm:flex-row sm:items-center sm:justify-between">
        <p>
          © 2026 Pomo · {text.project[0] && `${text.project[0]} `}
          <a
            href={AZEDEV_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--site-muted)] transition-colors hover:text-[var(--tomato)]"
          >
            AzeDev
          </a>{" "}
          {text.project[1]} ·{" "}
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--site-muted)] transition-colors hover:text-[var(--tomato)]"
          >
            {text.openSource}
          </a>
        </p>
        <p>{text.notAffiliated}</p>
      </div>
    </footer>
  );
}
