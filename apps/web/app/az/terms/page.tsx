import type { Metadata } from "next";
import Link from "next/link";
import Footer from "@/components/Footer";
import LangSwitch from "@/components/site/LangSwitch";
import { CONTACT_EMAIL, LEGAL_NAME } from "@/lib/links";

export const metadata: Metadata = {
  title: "Xidmət şərtləri",
  description: "Pomo Discord botu, saytı və masaüstü tətbiqi üçün xidmət şərtləri.",
  alternates: { canonical: "/az/terms", languages: { en: "/terms", az: "/az/terms" } },
};

export default function TermsPageAz() {
  return (
    <main className="site min-h-screen" lang="az">
      <div className="site-container max-w-[760px] pb-24 pt-28 md:pt-36">
        <LangSwitch current="az" en="/terms" az="/az/terms" />
        <p className="kicker mb-6">Hüquqi məlumat · Son yeniləmə: dekabr 2026</p>
        <h1 className="site-heading mb-12 text-[clamp(36px,5vw,56px)]">Xidmət şərtləri</h1>

        <div className="space-y-10 border-t border-[var(--site-line)] pt-10 text-[15px] leading-relaxed text-[var(--site-muted)] [&_h2]:mb-3 [&_h2]:text-[18px] [&_h2]:font-medium [&_h2]:tracking-[-0.01em] [&_h2]:text-[var(--site-fg)] [&_strong]:text-[var(--site-fg-2)]">
          <section>
            <h2>1. Biz kimik</h2>
            <p>
              Pomo (Pomo Discord botu, pomofocus.online saytı və Pomo Focus masaüstü tətbiqi) Azərbaycanda fəaliyyət
              göstərən {LEGAL_NAME} tərəfindən idarə olunur. Bizimlə{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-4">{CONTACT_EMAIL}</a>{" "}
              ünvanı və ya dəstək serverimiz vasitəsilə əlaqə saxlaya bilərsiniz.
            </p>
          </section>

          <section>
            <h2>2. Şərtlərin qəbulu</h2>
            <p>
              Pomo botunu Discord serverinizə əlavə etməklə və ya veb panelimizə daxil olmaqla bu Xidmət şərtlərinə əməl
              etməyə razılaşırsınız. Razı deyilsinizsə, xidmətlərimizdən istifadə etməyin.
            </p>
          </section>

          <section>
            <h2>3. Xidmətin təsviri</h2>
            <p>
              Pomo Discord əsasında işləyən məhsuldarlıq alətidir: istifadəçilərə fokus sessiyalarını izləməyə,
              tapşırıqlarını idarə etməyə və virtual ev heyvanları, bağ kimi oyunlaşdırılmış elementlərlə oxumağa kömək
              edir. Xidmət &quot;olduğu kimi&quot; təqdim olunur və istənilən funksiyanı istənilən vaxt dəyişmək və ya
              dayandırmaq hüququmuzu saxlayırıq.
            </p>
          </section>

          <section>
            <h2>4. İstifadəçinin öhdəlikləri</h2>
            <p>
              Botun funksiyalarından, iqtisadiyyatından və API limitlərindən sui-istifadə etməməyə razılaşırsınız. Fokus
              vaxtını və ya virtual valyutanı süni şəkildə artırmaq üçün makroslardan, self-botlardan və ya digər
              vasitələrdən istifadə qəti qadağandır və hesabın həmişəlik bloklanması ilə nəticələnir.
            </p>
          </section>

          <section>
            <h2>5. Virtual əşyalar</h2>
            <p>
              Hesabınızla bağlı bütün virtual əşyalar, təcrübə xalları (XP) və valyutalar Pomo-nun mülkiyyətində qalır.
              Onların real pul dəyəri yoxdur və nağd pula dəyişdirilə bilməz. Virtual əşyaları öz qərarımızla sıfırlaya,
              dəyişə və ya silə bilərik.
            </p>
          </section>

          <section>
            <h2>6. Pomo Plus və Pomo Pro planları</h2>
            <p>
              Pomo Plus (ayda 2,49 AZN və ya ildə 19,99 AZN) və Pomo Pro (ayda 3,49 AZN və ya ildə 26,99 AZN) alındıqları
              Discord hesabı üçün Pomo-da əlavə funksiyalar açan könüllü proqram təminatı abunələridir. Hər plan həmçinin
              30 günlük paket kimi satılır (Pomo Plus üçün 2,99 AZN, Pomo Pro üçün 3,99 AZN): paket bir dəfə ödənilir,
              kartınızı saxlamır və yenilənmir; yeni paket almaq 30 gün əlavə edir. Qiymətlər Azərbaycan manatı (AZN)
              ilədir; kartınız başqa valyutadadırsa, bankınız məbləği konvertasiya edir və öz komissiyasını əlavə edə
              bilər. Abunələr ləğv edilənədək eyni kartdan avtomatik yenilənir. İstənilən vaxt{" "}
              <Link href="/billing" className="underline underline-offset-4">pomofocus.online/billing</Link> səhifəsində və ya
              Discord-da <code>/premium status</code> əmri ilə ləğv edə bilərsiniz; planınız ödədiyiniz dövrün sonunadək
              aktiv qalır. Planlar başqasına ötürülmür. Plana daxil olan imkanları dəyişə bilərik; qiymət dəyişiklikləri
              barədə mövcud abunəçilərə əvvəlcədən məlumat verilir.
            </p>
            <p className="mt-3">
              Satıcı: {LEGAL_NAME}. Ödənişləri Azərbaycan Respublikası Mərkəzi Bankının lisenziyası ilə fəaliyyət göstərən
              ödəniş təşkilatı Epoint (epoint.az) emal edir. Kart məlumatlarınızı Epoint-in ödəniş səhifəsində daxil
              edirsiniz; biz kartınızın tam nömrəsini heç vaxt görmürük və saxlamırıq. Abunələr üçün Epoint yenilənmə
              ödənişlərini tutmaq məqsədilə kartı token şəklində saxlayır; 30 günlük paket kartı saxlamır.
            </p>
            <p className="mt-3">
              <strong>Pulun qaytarılması:</strong> hər ödəniş 14 günlük pulun qaytarılması zəmanəti ilə gəlir. Ətraflı:{" "}
              <Link href="/az/refunds" className="underline underline-offset-4">Pulun qaytarılması qaydaları</Link>.
            </p>
          </section>

          <section>
            <h2>7. Məsuliyyət</h2>
            <p>
              Pomo Discord Inc. ilə əlaqəli deyil, onun tərəfindən dəstəklənmir və təsdiqlənmir. Xidmətimizdən istifadə
              və ya məlumat itkisi nəticəsində yaranan birbaşa, dolayı, təsadüfi və ya nəticə etibarilə dəyən zərərə görə
              məsuliyyət daşımırıq.
            </p>
          </section>
        </div>
      </div>
      <Footer lang="az" />
    </main>
  );
}
