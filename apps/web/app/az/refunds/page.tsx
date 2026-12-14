import type { Metadata } from "next";
import Footer from "@/components/Footer";
import LangSwitch from "@/components/site/LangSwitch";
import { CONTACT_EMAIL, LEGAL_NAME, SUPPORT_SERVER_URL } from "@/lib/links";

export const metadata: Metadata = {
  title: "Pulun qaytarılması qaydaları",
  description: "Pomo Plus və Pomo Pro üzrə hər ödəniş 14 günlük pulun qaytarılması zəmanəti ilə gəlir.",
  alternates: { canonical: "/az/refunds", languages: { en: "/refunds", az: "/az/refunds" } },
};

export default function RefundsPageAz() {
  return (
    <main className="site min-h-screen" lang="az">
      <div className="site-container max-w-[760px] pb-24 pt-28 md:pt-36">
        <LangSwitch current="az" en="/refunds" az="/az/refunds" />
        <p className="kicker mb-6">Hüquqi məlumat · Son yeniləmə: oktyabr 2026</p>
        <h1 className="site-heading mb-12 text-[clamp(36px,5vw,56px)]">Pulun qaytarılması qaydaları</h1>

        <div className="space-y-10 border-t border-[var(--site-line)] pt-10 text-[15px] leading-relaxed text-[var(--site-muted)] [&_h2]:mb-3 [&_h2]:text-[18px] [&_h2]:font-medium [&_h2]:tracking-[-0.01em] [&_h2]:text-[var(--site-fg)] [&_strong]:text-[var(--site-fg-2)]">
          <section>
            <h2>14 günlük pulun qaytarılması zəmanəti</h2>
            <p>
              Pomo Plus və Pomo Pro üzrə hər ödəniş, o cümlədən yenilənmə ödənişləri, 14 günlük pulun qaytarılması
              zəmanəti ilə gəlir. Ödənişdən sonra 14 gün ərzində müraciət etsəniz, heç bir sual verilmədən pulunuz tam
              qaytarılır. Pul ödəniş etdiyiniz karta qaytarılır; bankınızdan asılı olaraq adətən bir neçə iş günü ərzində
              daxil olur.
            </p>
          </section>

          <section>
            <h2>Pulun qaytarılmasını necə tələb etmək olar</h2>
            <p>
              Discord istifadəçi adınızı və ödəniş tarixini göstərməklə{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-4">{CONTACT_EMAIL}</a> ünvanına yazın
              və ya{" "}
              <a href={SUPPORT_SERVER_URL} target="_blank" rel="noreferrer" className="underline underline-offset-4">dəstək serverində</a>{" "}
              bizə müraciət edin.
            </p>
          </section>

          <section>
            <h2>Abunənin ləğvi</h2>
            <p>
              Abunənizi istənilən vaxt pomofocus.online/billing səhifəsində və ya Discord-da <code>/premium status</code>{" "}
              əmri ilə ləğv edə bilərsiniz. Bundan sonra sizdən ödəniş tutulmayacaq və planınız artıq ödədiyiniz dövrün
              sonunadək aktiv qalacaq. Pul qaytarılarsa, həmin dövr üçün plan sona çatır.
            </p>
          </section>

          <section>
            <h2>Ödənişləri kim emal edir</h2>
            <p>
              Satıcı: {LEGAL_NAME}. Ödənişləri və pulun qaytarılmasını Azərbaycan Respublikası Mərkəzi Bankının lisenziyası
              ilə fəaliyyət göstərən ödəniş təşkilatı Epoint (epoint.az) emal edir. Ödənişlə bağlı suallarınızla ilk
              növbədə yuxarıdakı əlaqə vasitələri ilə bizə müraciət edin.
            </p>
          </section>
        </div>
      </div>
      <Footer lang="az" />
    </main>
  );
}
