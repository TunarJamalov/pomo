import Image from "next/image";
import Link from "next/link";
import { Check } from "lucide-react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import Footer from "@/components/Footer";
import LangSwitch, { type SiteLang } from "@/components/site/LangSwitch";
import ProSignInButton from "@/components/site/ProSignInButton";
import { SUPPORT_SERVER_URL } from "@/lib/links";
import { PASS_DAYS, PRO_TIERS, PRO_TIERS_AZ, type ProTier } from "@/lib/billing";
import { canBuy, currentGift, currentPass, currentSubscription, epointConfigured, type ActivePass, type FreePlan } from "@/lib/epoint";

type Tier = (typeof PRO_TIERS)[ProTier];

/** Everything on /pricing that is written in words, in English and Azerbaijani. */
const COPY = {
  en: {
    path: "/pricing",
    dateLocale: "en-GB",
    kicker: "Pricing",
    heading: "Pomo stays free. Plus and Pro make it go further.",
    intro: "Two optional plans for your Discord account: monthly, yearly or a 30-day pass that never renews. The timers, voice tracking, garden and stats stay free for everyone.",
    mostFeatures: "Most features",
    perMonth: "/ month",
    priceLine: (p: Tier) => `about ${p.usdMonthly} · or ${p.yearly} a year (${p.yearlyPerMonth} a month)`,
    passLine: (p: Tier) => `or ${p.pass} for ${PASS_DAYS} days, paid once, no renewal`,
    trial: ["Not sure yet? Try Pro free for 7 days: run", "in Discord. No card needed."],
    questions: "Questions",
    freeForever: "Free forever",
    moreQuestions: "More questions?",
    askSupport: "Ask in the support server",
    freeFeatures: [
      "Focus timers: /study, /pomodoro and group /team sessions",
      "Automatic voice study tracking",
      "Garden with 6 plots, pets and the market",
      "5 habits, streaks and server goals",
      "Stats, weekly recaps and leaderboards",
      "Web dashboard and the desktop app",
    ],
    faq: [
      ["What do I get?", "A plan for your Discord account: a monthly or yearly subscription, or a 30-day pass you pay for once. The plan's features unlock in the Pomo bot and on the dashboard for as long as it is active."],
      ["Plus or Pro?", "Plus is for growing faster: more water, a second daily reward, a bigger garden and 10 habits. Pro adds streak recovery, insights into when you study best, lofi radio for your voice channel and 15 habits."],
      ["Does paying change the leaderboard?", "No. Leaderboards rank focus minutes, and paid plans never add minutes. Plus and Pro make your garden grow faster; they don't move you up."],
      ["How do I cancel?", "Open pomofocus.online/billing (or run /premium status in Discord) and press Cancel. Nothing more is charged and you keep your plan until the end of the period you paid for. A 30-day pass has nothing to cancel: it simply ends."],
      ["Which currency?", "Plans are charged in Azerbaijani manat (AZN) through Epoint, a payment provider licensed by the Central Bank of Azerbaijan. The manat is fixed to the US dollar at 1.70, so 2.49 AZN is about $1.46 and 3.49 AZN about $2.05. If your card is in another currency, your bank converts the amount and may add a foreign card fee."],
      ["Does it renew?", "Monthly and yearly plans renew on the same card until you cancel; your billing page shows the next payment date. The 30-day pass is paid once, doesn't save your card and never renews. Another pass adds 30 more days."],
      ["Refunds", "Every payment has a 14-day money-back guarantee: ask within 14 days for a full refund, no questions asked."],
    ],
    // Only while sales are open: the trial is offered in Discord only then (apps/bot/utils/proTrial.js)
    trialFaq: ["Can I try it first?", "Yes. Run /premium in Discord and press \"Try Pro free\": every Pro perk for 7 days, no card, nothing to cancel. Once per Discord account."],
    promises: [
      "Full refund within 14 days, no questions asked",
      "Leaderboards rank focus minutes: paid plans never add minutes",
      "Cancel any time from your billing page",
    ],
    yourPlan: "Your plan · manage",
    managePlan: "Manage your plan",
    afterProPass: "Available after your Pro pass ends",
    afterFreePro: "Available after your free Pro plan ends",
    passRunsUntil: (date: string) => `Your pass runs until ${date}. Another one adds ${PASS_DAYS} days.`,
    giftRunsUntil: (date: string) => `Your free plan runs until ${date}. A pass adds ${PASS_DAYS} days after it.`,
    monthButton: "/ month",
    yearButton: "/ year",
    passButton: `${PASS_DAYS} days, no renewal`,
    signIn: (name: string) => `Sign in to get ${name}`,
    comingSoon: "Coming soon",
  },
  az: {
    path: "/az/pricing",
    dateLocale: "az-AZ",
    kicker: "Qiymətlər",
    heading: "Pomo pulsuz qalır. Plus və Pro onu daha da gücləndirir.",
    intro: "Discord hesabınız üçün iki könüllü plan: aylıq, illik və ya yenilənməyən 30 günlük paket. Taymerlər, səsli kanallarda oxu vaxtının izlənməsi, bağ və statistika hamı üçün pulsuz qalır.",
    mostFeatures: "Ən çox imkan",
    perMonth: "/ ay",
    priceLine: (p: Tier) => `təxminən ${p.usdMonthly} · və ya ildə ${p.yearly} (ayda ${p.yearlyPerMonth})`,
    passLine: (p: Tier) => `və ya ${PASS_DAYS} gün üçün ${p.pass}, bir dəfə ödənilir, yenilənmir`,
    trial: ["Hələ qərar verməmisiniz? Pro-nu 7 gün pulsuz sınayın: Discord-da", "yazın. Kart lazım deyil."],
    questions: "Suallar",
    freeForever: "Həmişə pulsuz",
    moreQuestions: "Başqa sualınız var?",
    askSupport: "Dəstək serverində soruşun",
    freeFeatures: [
      "Fokus taymerləri: /study, /pomodoro və qrup üçün /team sessiyaları",
      "Səsli kanallarda oxu vaxtının avtomatik izlənməsi",
      "6 sahəli bağ, ev heyvanları və bazar",
      "5 vərdiş, seriyalar və server hədəfləri",
      "Statistika, həftəlik xülasələr və liderlər cədvəli",
      "Veb panel və masaüstü tətbiq",
    ],
    faq: [
      ["Nə əldə edirəm?", "Discord hesabınız üçün plan: aylıq və ya illik abunə, yaxud bir dəfə ödənilən 30 günlük paket. Plan aktiv olduğu müddətdə onun funksiyaları Pomo botunda və veb paneldə açılır."],
      ["Plus, yoxsa Pro?", "Plus daha sürətli inkişaf üçündür: daha çox su, ikinci gündəlik mükafat, daha böyük bağ və 10 vərdiş. Pro bunlara seriyanın bərpasını, ən yaxşı nə vaxt oxuduğunuz barədə təhlilləri, səsli kanalınız üçün lofi radionu və 15 vərdişi əlavə edir."],
      ["Ödəniş liderlər cədvəlinə təsir edir?", "Xeyr. Liderlər cədvəli fokus dəqiqələrinə görə sıralanır və ödənişli planlar heç vaxt dəqiqə əlavə etmir. Plus və Pro bağınızı daha sürətli böyüdür, sizi cədvəldə yuxarı qaldırmır."],
      ["Necə ləğv edim?", "pomofocus.online/billing səhifəsini açın (və ya Discord-da /premium status yazın) və \"Cancel\" düyməsini basın. Bundan sonra heç bir ödəniş tutulmur və plan ödədiyiniz dövrün sonunadək qalır. 30 günlük paketdə ləğv ediləcək heç nə yoxdur: o, sadəcə bitir."],
      ["Hansı valyuta ilə?", "Ödəniş Azərbaycan manatı (AZN) ilə, Azərbaycan Respublikası Mərkəzi Bankının lisenziyalı ödəniş təşkilatı olan Epoint vasitəsilə aparılır. Manat ABŞ dollarına 1,70 məzənnəsi ilə bağlıdır: 2,49 AZN təxminən 1,46 $, 3,49 AZN isə təxminən 2,05 $ edir. Kartınız başqa valyutadadırsa, bankınız məbləği konvertasiya edir və xarici kart komissiyası tuta bilər."],
      ["Avtomatik yenilənir?", "Aylıq və illik planlar siz ləğv edənədək eyni kartdan yenilənir; növbəti ödəniş tarixi ödəniş səhifənizdə göstərilir. 30 günlük paket bir dəfə ödənilir, kartınızı saxlamır və heç vaxt yenilənmir. Yeni paket daha 30 gün əlavə edir."],
      ["Pulun qaytarılması", "Hər ödəniş üçün 14 günlük zəmanət var: 14 gün ərzində müraciət etsəniz, heç bir sual verilmədən pulunuz tam qaytarılır."],
    ],
    trialFaq: ["Əvvəlcə sınaya bilərəm?", "Bəli. Discord-da /premium yazın və \"Try Pro free\" düyməsini basın: Pro-nun bütün üstünlükləri 7 gün, kart tələb olunmur, ləğv etməyə ehtiyac yoxdur. Hər Discord hesabı üçün bir dəfə."],
    promises: [
      "14 gün ərzində pulun tam qaytarılması, sualsız",
      "Liderlər cədvəli fokus dəqiqələrini sıralayır: ödənişli planlar dəqiqə əlavə etmir",
      "İstənilən vaxt ödəniş səhifənizdən ləğv edin",
    ],
    yourPlan: "Sizin planınız · idarə et",
    managePlan: "Planı idarə et",
    afterProPass: "Pro paketiniz bitdikdən sonra mümkündür",
    afterFreePro: "Pulsuz Pro planınız bitdikdən sonra mümkündür",
    passRunsUntil: (date: string) => `Paketiniz ${date} tarixinədək aktivdir. Yeni paket ${PASS_DAYS} gün əlavə edir.`,
    giftRunsUntil: (date: string) => `Pulsuz planınız ${date} tarixinədək aktivdir. Paket ondan sonra ${PASS_DAYS} gün əlavə edir.`,
    monthButton: "/ ay",
    yearButton: "/ il",
    passButton: `${PASS_DAYS} gün, yenilənmir`,
    signIn: (name: string) => `${name} üçün daxil olun`,
    comingSoon: "Tezliklə",
  },
} as const;

type Copy = (typeof COPY)[SiteLang];

/** The /pricing page in either language; the plans, prices and checkout are the same. */
export default async function PricingView({ lang }: { lang: SiteLang }) {
  const t: Copy = COPY[lang];
  const tiers = (Object.keys(PRO_TIERS) as ProTier[]).map(tier => {
    const base = PRO_TIERS[tier];
    return { tier, ...base, ...(lang === "az" ? PRO_TIERS_AZ[tier] : { pitch: base.pitch, perks: base.perks }) };
  });
  const session = await getServerSession(authOptions);
  const discordId = (session?.user as { id?: string } | undefined)?.id;
  const salesOpen = epointConfigured() && process.env.PRO_SALES_OPEN === "true";
  const buyer = discordId ? canBuy(discordId) : false;
  const current = discordId ? currentSubscription(discordId) : null;
  const pass = discordId && !current ? currentPass(discordId) : null;
  const gift = discordId && !current ? currentGift(discordId) : null;
  const faq = salesOpen ? [t.faq[0], t.trialFaq, ...t.faq.slice(1)] : t.faq;

  return (
    <main className="site min-h-screen" lang={lang}>
      <section className="pb-16 pt-28 md:pb-20 md:pt-36">
        <div className="site-container">
          <LangSwitch current={lang} en={COPY.en.path} az={COPY.az.path} />
          <p className="kicker mb-6">{t.kicker}</p>
          <h1 className="site-heading max-w-[760px] text-[clamp(40px,6.5vw,72px)]">{t.heading}</h1>
          <p className="mt-6 max-w-[600px] text-[17px] leading-relaxed text-[var(--site-muted)]">{t.intro}</p>
        </div>
      </section>

      <section id="pricing" className="scroll-mt-24 border-t border-[var(--site-line)] py-16 md:py-24">
        <div className="site-container grid gap-4 md:grid-cols-2">
          {tiers.map(p => (
            <div
              key={p.tier}
              className={`panel flex flex-col justify-between gap-10 p-7 md:p-10 ${p.tier === "pro" ? "ring-1 ring-[var(--tomato)]" : ""}`}
            >
              <div>
                <div className="mb-6 flex items-center justify-between gap-3">
                  <h2 className="flex items-center gap-3 text-[20px] font-medium tracking-[-0.02em] text-[var(--site-fg)]">
                    <Image src={`/badges/${p.tier}.png`} alt="" width={36} height={36} />
                    {p.name}
                  </h2>
                  {p.tier === "pro" && (
                    <span className="rounded-full bg-[var(--tomato-soft)] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--tomato)]">
                      {t.mostFeatures}
                    </span>
                  )}
                </div>
                <p className="mb-6 text-[15px] leading-relaxed text-[var(--site-fg-2)]">{p.pitch}</p>
                <p className="text-[44px] font-semibold tracking-[-0.03em] text-[var(--site-fg)]">
                  {p.monthly}
                  <span className="ml-1 text-[16px] font-normal text-[var(--site-muted)]">{t.perMonth}</span>
                </p>
                <p className="mt-2 text-[14px] text-[var(--site-muted)]">{t.priceLine(PRO_TIERS[p.tier])}</p>
                <p className="mt-1 text-[14px] text-[var(--site-muted)]">{t.passLine(PRO_TIERS[p.tier])}</p>
                <ul className="mt-8 border-t border-[var(--site-line)]">
                  {p.perks.map(([title, detail]) => (
                    <li key={title} className="flex items-baseline justify-between gap-4 border-b border-[var(--site-line)] py-2.5">
                      <span className="flex items-center gap-2 text-[14px] text-[var(--site-fg)]">
                        <Check size={13} className="shrink-0 text-[var(--status-live)]" />
                        {title}
                      </span>
                      <span className="text-right text-[13px] text-[var(--site-muted)]">{detail}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <BuyArea t={t} lang={lang} tier={p.tier} name={p.name} monthly={p.monthly} yearly={p.yearly} pass={p.pass}
                signedIn={Boolean(discordId)} salesOpen={salesOpen} canBuy={buyer} currentPlan={current?.plan ?? null}
                activePass={pass} gift={gift} />
            </div>
          ))}
        </div>
        <div className="site-container mt-8">
          {salesOpen && !current && (
            <p className="mb-5 text-[15px] text-[var(--site-fg-2)]">
              {t.trial[0]} <code className="font-mono text-[14px]">/premium</code> {t.trial[1]}
            </p>
          )}
          <ul className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-x-8">
            {t.promises.map(promise => (
              <li key={promise} className="flex items-center gap-2 text-[14px] text-[var(--site-muted)]">
                <Check size={13} className="shrink-0 text-[var(--status-live)]" />
                {promise}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-t border-[var(--site-line)] py-16 md:py-24">
        <div className="site-container grid gap-10 md:grid-cols-2">
          <div>
            <p className="kicker mb-5">{t.questions}</p>
            <dl className="divide-y divide-[var(--site-line)] border-y border-[var(--site-line)]">
              {faq.map(([q, a]) => (
                <div key={q} className="py-5">
                  <dt className="text-[15px] font-medium text-[var(--site-fg)]">{q}</dt>
                  <dd className="mt-2 text-[14px] leading-relaxed text-[var(--site-muted)]">{a}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <p className="kicker mb-5">{t.freeForever}</p>
            <div className="panel p-6 md:p-8">
              <ul className="grid gap-3">
                {t.freeFeatures.map(feature => (
                  <li key={feature} className="flex items-start gap-2 text-[14px] leading-relaxed text-[var(--site-fg-2)]">
                    <Check size={13} className="mt-1 shrink-0 text-[var(--status-live)]" />
                    {feature}
                  </li>
                ))}
              </ul>
            </div>
            <p className="mt-8 text-[14px] text-[var(--site-muted)]">
              {t.moreQuestions}{" "}
              <a href={SUPPORT_SERVER_URL} target="_blank" rel="noreferrer" className="text-[var(--site-fg)] underline underline-offset-4">
                {t.askSupport}
              </a>
              .
            </p>
          </div>
        </div>
      </section>

      <Footer lang={lang} />
    </main>
  );
}

const formatDate = (value: string, locale: string) =>
  new Date(`${value.replace(" ", "T")}Z`).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** The bottom of a plan card: monthly / yearly / 30-day pass buttons, sign-in, or "coming soon". */
function BuyArea({ t, lang, tier, name, monthly, yearly, pass, signedIn, salesOpen, canBuy, currentPlan, activePass, gift }: {
  t: Copy; lang: SiteLang; tier: ProTier; name: string; monthly: string; yearly: string; pass: string;
  signedIn: boolean; salesOpen: boolean; canBuy: boolean; currentPlan: ProTier | null; activePass: ActivePass | null;
  gift: FreePlan | null;
}) {
  if (currentPlan) {
    return (
      <Link href="/billing" className="btn btn-outline w-full">
        {currentPlan === tier ? t.yourPlan : t.managePlan}
      </Link>
    );
  }
  // Plus would replace the Pro days left on a pass (the checkout refuses it too)
  if (canBuy && tier === "plus" && activePass?.plan === "pro") {
    return <span className="btn btn-outline w-full opacity-60">{t.afterProPass}</span>;
  }
  // A free plan given by hand: only a pass that waits for it (the checkout and the bot refuse the rest)
  if (canBuy && tier === "plus" && gift?.pro) {
    return <span className="btn btn-outline w-full opacity-60">{t.afterFreePro}</span>;
  }
  if (canBuy) {
    return (
      <div>
        {activePass?.plan === tier && (
          <p className="mb-3 text-[13px] text-[var(--site-muted)]">
            {t.passRunsUntil(formatDate(activePass.expires_at, t.dateLocale))}
          </p>
        )}
        {gift && (
          <p className="mb-3 text-[13px] text-[var(--site-muted)]">
            {t.giftRunsUntil(formatDate(gift.expires_at, t.dateLocale))}
          </p>
        )}
        <form action="/api/billing/epoint/checkout" method="post" className="grid gap-2 sm:grid-cols-2">
          <input type="hidden" name="plan" value={tier} />
          {/* Opens Epoint's payment page in the same language as this page */}
          <input type="hidden" name="lang" value={lang} />
          {!gift && (
            <>
              <button type="submit" name="cycle" value="monthly" className="btn btn-tomato w-full">
                {monthly} {t.monthButton}
              </button>
              <button type="submit" name="cycle" value="yearly" className="btn btn-outline w-full">
                {yearly} {t.yearButton}
              </button>
            </>
          )}
          <button type="submit" name="cycle" value="pass" className={`btn w-full sm:col-span-2 ${gift ? "btn-tomato" : "btn-outline"}`}>
            {pass} · {t.passButton}
          </button>
        </form>
      </div>
    );
  }
  if (salesOpen && !signedIn) {
    return <ProSignInButton label={t.signIn(name)} className="btn btn-tomato w-full" callbackUrl={`${t.path}?plan=${tier}#pricing`} />;
  }
  return <span className="btn btn-outline w-full opacity-60">{t.comingSoon}</span>;
}
