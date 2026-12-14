import type { Metadata } from "next";
import PricingView from "@/components/site/PricingView";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Pomo Plus (2.49 AZN/month) and Pomo Pro (3.49 AZN/month), or a one-off 30-day pass, unlock extra features in the Pomo Discord bot: 2x water, a bigger garden, more habits, streak shields, advanced stats and 24/7 lofi radio.",
  alternates: { canonical: "/pricing", languages: { en: "/pricing", az: "/az/pricing" } },
};

export const revalidate = 0;

export default function PricingPage() {
  return <PricingView lang="en" />;
}
