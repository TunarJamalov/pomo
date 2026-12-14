import type { Metadata } from "next";
import Footer from "@/components/Footer";
import LangSwitch from "@/components/site/LangSwitch";

export const metadata: Metadata = {
  title: "Məxfilik siyasəti",
  description: "Pomo Discord botu və pomofocus.online hansı məlumatları saxlayır və onlardan necə istifadə edir.",
  alternates: { canonical: "/az/privacy", languages: { en: "/privacy", az: "/az/privacy" } },
};

export default function PrivacyPageAz() {
  return (
    <main className="site min-h-screen" lang="az">
      <div className="site-container max-w-[760px] pb-24 pt-28 md:pt-36">
        <LangSwitch current="az" en="/privacy" az="/az/privacy" />
        <p className="kicker mb-6">Hüquqi məlumat · Son yeniləmə: oktyabr 2026</p>
        <h1 className="site-heading mb-12 text-[clamp(36px,5vw,56px)]">Məxfilik siyasəti</h1>

        <div className="space-y-10 border-t border-[var(--site-line)] pt-10 text-[15px] leading-relaxed text-[var(--site-muted)] [&_h2]:mb-3 [&_h2]:text-[18px] [&_h2]:font-medium [&_h2]:tracking-[-0.01em] [&_h2]:text-[var(--site-fg)] [&_strong]:text-[var(--site-fg-2)]">
          <section>
            <h2>1. Giriş</h2>
            <p>
              Pomo-ya xoş gəlmisiniz. Bu Məxfilik siyasəti Discord botumuzdan və veb panelimizdən istifadə etdiyiniz zaman
              məlumatlarınızı necə topladığımızı, istifadə etdiyimizi və qoruduğumuzu izah edir. Məxfiliyinizin
              qorunması bizim üçün vacibdir.
            </p>
          </section>

          <section>
            <h2>2. Topladığımız məlumatlar</h2>
            <ul className="list-disc space-y-2 pl-6">
              <li><strong>Discord məlumatları:</strong> veb paneldə kimliyinizi təsdiqləmək üçün Discord OAuth2 vasitəsilə Discord istifadəçi ID-nizi, istifadəçi adınızı və avatarınızı alırıq.</li>
              <li><strong>Məhsuldarlıq məlumatları:</strong> statistika və təhlillər göstərmək üçün botla başlatdığınız fokus sessiyalarını, o cümlədən onların müddətini, başlama və bitmə vaxtını saxlayırıq.</li>
              <li><strong>Virtual əşyalar:</strong> oyundakı irəliləyişinizi izləmək üçün virtual bağınız, ev heyvanlarınız və inventarınızla bağlı məlumatlar saxlanılır.</li>
            </ul>
          </section>

          <section>
            <h2>3. Məlumatlardan necə istifadə edirik</h2>
            <p>Topladığımız məlumatlar yalnız Pomo xidmətini təqdim etmək və təkmilləşdirmək üçün istifadə olunur. Məsələn:</p>
            <ul className="mt-2 list-disc space-y-2 pl-6">
              <li>Veb panelinizdə şəxsi statistikanızı göstərmək üçün.</li>
              <li>İctimai profilinizi qlobal liderlər cədvəlində sıralamaq üçün.</li>
              <li>Dostlarınızın oxu statusunuzu görməsi üçün (dostluq sorğusunu təsdiqləsəniz).</li>
            </ul>
          </section>

          <section>
            <h2>4. Məlumatların ötürülməsi</h2>
            <p>
              Şəxsi məlumatlarınızı üçüncü tərəflərə satmır, dəyişmir və ötürmürük. Məlumatlarınız özəl serverlərimizdə
              təhlükəsiz saxlanılır və yalnız qorunan API-miz vasitəsilə əlçatandır.
            </p>
            <p className="mt-3">
              Pomo Plus və ya Pomo Pro alsanız, ödənişi Epoint (epoint.az) emal edir və kart məlumatlarınızı öz məxfilik
              siyasətinə uyğun idarə edir; biz kartınızın tam nömrəsini heç vaxt görmürük. Biz Discord ID-nizi,
              planınızı, ödəniş nəticələrini, maskalanmış kart nömrəsini (məsələn, 416973******1234) və yenilənmə
              ödənişlərini tutmağa imkan verən Epoint kart tokenini saxlayırıq və onlardan yalnız abunənizi idarə etmək
              üçün istifadə edirik.
            </p>
          </section>

          <section>
            <h2>5. Hüquqlarınız</h2>
            <p>
              Bütün məlumatlarınızın silinməsini tələb etmək hüququnuz var. Pomo hesabınızı silmək istəsəniz, Discord
              botunda silmə əmrindən istifadə edə və ya dəstək serverimizdə bizə yaza bilərsiniz.
            </p>
          </section>
        </div>
      </div>
      <Footer lang="az" />
    </main>
  );
}
