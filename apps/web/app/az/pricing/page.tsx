import type { Metadata } from "next";
import PricingView from "@/components/site/PricingView";

export const metadata: Metadata = {
  title: "Qiymətlər",
  description: "Pomo Plus (ayda 2.49 AZN) və Pomo Pro (ayda 3.49 AZN), yaxud bir dəfəlik 30 günlük paket Pomo Discord botunda əlavə funksiyalar açır: 2x su, daha böyük bağ, daha çox vərdiş, seriya qoruyucuları, ətraflı statistika və 24/7 lofi radio.",
  alternates: { canonical: "/az/pricing", languages: { en: "/pricing", az: "/az/pricing" } },
};

export const revalidate = 0;

export default function PricingPageAz() {
  return <PricingView lang="az" />;
}
