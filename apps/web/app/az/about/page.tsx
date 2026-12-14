import type { Metadata } from "next";
import Link from "next/link";
import Footer from "@/components/Footer";
import LangSwitch from "@/components/site/LangSwitch";
import { AZEDEV_URL, CONTACT_EMAIL, LEGAL_NAME, SUPPORT_SERVER_URL } from "@/lib/links";

export const metadata: Metadata = {
  title: "Haqqımızda",
  description: "Pomo Discord üçün fokus və oxu köməkçisidir; Azərbaycanda Azedev tərəfindən hazırlanır.",
  alternates: { canonical: "/az/about", languages: { en: "/about", az: "/az/about" } },
};

export default function AboutPageAz() {
  return (
    <main className="site min-h-screen" lang="az">
      <div className="site-container max-w-[760px] pb-24 pt-28 md:pt-36">
        <LangSwitch current="az" en="/about" az="/az/about" />
        <p className="kicker mb-6">Şirkət</p>
        <h1 className="site-heading mb-12 text-[clamp(36px,5vw,56px)]">Haqqımızda</h1>

        <div className="space-y-10 border-t border-[var(--site-line)] pt-10 text-[15px] leading-relaxed text-[var(--site-muted)] [&_h2]:mb-3 [&_h2]:text-[18px] [&_h2]:font-medium [&_h2]:tracking-[-0.01em] [&_h2]:text-[var(--site-fg)] [&_strong]:text-[var(--site-fg-2)]">
          <section>
            <h2>Pomo nədir</h2>
            <p>
              Pomo Discord üçün fokus və oxu köməkçisidir. O, Pomodoro taymerlərini (tək və ya dostlarla birlikdə) işə
              salır, səsli kanallarda oxu vaxtını izləyir və müntəzəm işi seriyalara, böyüyən bağa və həftəlik
              hesabatlara çevirir. Pomo Discord serverlərində, şəxsi mesajlarda, bu saytda və Pomo Focus masaüstü
              tətbiqində işləyir.
            </p>
          </section>

          <section>
            <h2>Kim hazırlayır</h2>
            <p>
              Pomo Azərbaycanda fəaliyyət göstərən proqram təminatı tərtibatçısı <strong>{LEGAL_NAME}</strong> tərəfindən
              hazırlanır və idarə olunur (
              <a href={AZEDEV_URL} target="_blank" rel="noreferrer" className="underline underline-offset-4">azedev.com</a>
              ). Botu, saytı və masaüstü tətbiqi özümüz hazırlayır və idarə edirik, dəstək suallarını da birbaşa özümüz
              cavablandırırıq.
            </p>
          </section>

          <section>
            <h2>Nə satırıq</h2>
            <p>
              Pomo-dan istifadə pulsuzdur. İki könüllü plan, Pomo Plus və Pomo Pro, daha çoxunu istəyənlər üçün əlavə
              funksiyalar açır; qiymətlər{" "}
              <Link href="/az/pricing" className="underline underline-offset-4">qiymətlər səhifəsindədir</Link>. Bunlar
              rəqəmsal xidmətlərdir: fiziki məhsul və çatdırılma yoxdur. Ödənişdən dərhal sonra planın funksiyaları
              Discord hesabınız üçün Pomo-da aktivləşir.
            </p>
            <p className="mt-3">
              Ödənişləri Azərbaycan Respublikası Mərkəzi Bankının lisenziyası ilə fəaliyyət göstərən ödəniş təşkilatı
              Epoint (epoint.az) emal edir və hər ödəniş 14 günlük pulun qaytarılması zəmanəti ilə gəlir (
              <Link href="/az/refunds" className="underline underline-offset-4">pulun qaytarılması qaydaları</Link>).
            </p>
          </section>

          <section>
            <h2>Əlaqə</h2>
            <p>
              <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-4">{CONTACT_EMAIL}</a> ünvanına yazın
              və ya{" "}
              <a href={SUPPORT_SERVER_URL} target="_blank" rel="noreferrer" className="underline underline-offset-4">dəstək serverimizdə</a>{" "}
              soruşun. Bizimlə əlaqənin bütün yolları{" "}
              <Link href="/az/contact" className="underline underline-offset-4">əlaqə səhifəsindədir</Link>.
            </p>
          </section>
        </div>
      </div>
      <Footer lang="az" />
    </main>
  );
}
