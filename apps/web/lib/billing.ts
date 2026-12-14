/**
 * Pomo's two paid plans, charged in AZN through Epoint (saved-card renewals only take AZN).
 * Monthly and yearly renew on a saved card; the 30-day pass is paid once and never renews.
 * Keep prices and perks in sync with the bot (EPOINT_PRICES in apps/bot/utils/epoint.js,
 * planPlusItems/planProItems in apps/bot/utils/i18n.js).
 */
export const PRO_TIERS = {
  plus: {
    name: "Pomo Plus",
    amount: { monthly: "2.49", yearly: "19.99", pass: "2.99" },
    monthly: "2.49 AZN",
    yearly: "19.99 AZN",
    pass: "2.99 AZN",
    yearlyPerMonth: "1.67 AZN",
    usdMonthly: "$1.46",
    pitch: "Grow faster. For everyone who plays the garden and quests every day.",
    perks: [
      ["2x Water", "On every focus session: solo, team and voice"],
      ["2nd daily reward", "/daily premium: +5 💧 and 5–8 fruits"],
      ["Better quests", "+50% water, 2 fruits each"],
      ["Bigger garden", "8 plots instead of 6"],
      ["More habits", "10 habits instead of 5"],
      ["Your style", "/proprofile accent and badge, no upgrade messages"],
    ],
  },
  pro: {
    name: "Pomo Pro",
    amount: { monthly: "3.49", yearly: "26.99", pass: "3.99" },
    monthly: "3.49 AZN",
    yearly: "26.99 AZN",
    pass: "3.99 AZN",
    yearlyPerMonth: "2.25 AZN",
    usdMonthly: "$2.05",
    pitch: "Never lose your streak, and know when you study best.",
    perks: [
      ["Everything in Plus", "All of the Plus perks"],
      ["Streak recovery", "/streak recover brings a broken streak back once every 30 days, plus 3 Streak Shields a month"],
      ["Personal insights", "Your best study hour, weekly pattern and trend in /stats, plus /mygoal and /dataexport"],
      ["24/7 lofi radio", "/lofi plays for everyone in your voice channel"],
      ["Pomo assistant", "Reminders at your best hour, before exams and when you've been away"],
      ["15 habits", "The most habits you can track"],
      ["Session card themes", "7 looks for your session complete card"],
      ["Unlimited personas", "Switch /persona whenever you like"],
      ["Priority help", "In the support server"],
    ],
  },
} as const;

export type ProTier = keyof typeof PRO_TIERS;

/** Azerbaijani pitch and perks for /az/pricing; same order and meaning as PRO_TIERS above. */
export const PRO_TIERS_AZ: Record<ProTier, { pitch: string; perks: ReadonlyArray<readonly [string, string]> }> = {
  plus: {
    pitch: "Daha sürətli inkişaf edin. Hər gün bağ və tapşırıqlarla məşğul olanlar üçün.",
    perks: [
      ["2x su", "Hər fokus sessiyasında: tək, komanda və səsli kanalda"],
      ["2-ci gündəlik mükafat", "/daily premium: +5 💧 və 5–8 meyvə"],
      ["Daha yaxşı tapşırıqlar", "+50% su, hər birinə 2 meyvə"],
      ["Daha böyük bağ", "6 əvəzinə 8 sahə"],
      ["Daha çox vərdiş", "5 əvəzinə 10 vərdiş"],
      ["Öz üslubunuz", "/proprofile rəngi və nişanı, təkmilləşdirmə mesajları olmadan"],
    ],
  },
  pro: {
    pitch: "Seriyanızı heç vaxt itirməyin və ən yaxşı nə vaxt oxuduğunuzu bilin.",
    perks: [
      ["Plus-dakı hər şey", "Plus-ın bütün üstünlükləri"],
      ["Seriyanın bərpası", "/streak recover qırılmış seriyanı 30 gündə bir dəfə qaytarır, üstəlik ayda 3 Streak Shield"],
      ["Şəxsi təhlillər", "/stats-da ən yaxşı oxu saatınız, həftəlik ritminiz və trend, üstəlik /mygoal və /dataexport"],
      ["24/7 lofi radio", "/lofi səsli kanalınızdakı hər kəs üçün çalır"],
      ["Pomo köməkçisi", "Ən yaxşı saatınızda, imtahanlardan əvvəl və uzun fasilədən sonra xatırlatmalar"],
      ["15 vərdiş", "İzləyə biləcəyiniz ən çox vərdiş"],
      ["Sessiya kartı mövzuları", "Sessiya tamamlandı kartı üçün 7 görünüş"],
      ["Limitsiz personalar", "/persona-nı istədiyiniz vaxt dəyişin"],
      ["Prioritet dəstək", "Dəstək serverində"],
    ],
  },
};
/** `pass` = 30 days, paid once, no saved card, no renewal. */
export type BillingCycle = "monthly" | "yearly" | "pass";

export const isProTier = (value: unknown): value is ProTier => value === "plus" || value === "pro";
export const isBillingCycle = (value: unknown): value is BillingCycle => value === "monthly" || value === "yearly" || value === "pass";

export const PASS_DAYS = 30;
