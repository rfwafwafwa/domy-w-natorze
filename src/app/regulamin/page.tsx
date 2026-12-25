import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Regulamin rezerwacji",
  description: "Zasady dokonywania rezerwacji i korzystania z platformy Domy w Naturze.",
  alternates: { canonical: "/regulamin" },
};

export default async function TermsPage() {
  const settings = await getSettings();
  return (
    <LegalPage title="Regulamin rezerwacji" updatedAt="1 stycznia 2026">
      <p>
        Niniejszy regulamin określa zasady korzystania z platformy rezerwacyjnej Domy w Naturze, prowadzonej przez
        {` ${settings.brand.companyName}`} z siedzibą pod adresem {settings.brand.companyAddress}. Korzystanie z serwisu
        oznacza akceptację regulaminu.
      </p>

      <h2>1. Zakres usług</h2>
      <p>
        Platforma umożliwia przeglądanie ofert domków wypoczynkowych oraz dokonywanie rezerwacji online. Umowa najmu
        obiektu zawierana jest pomiędzy gościem a podmiotem zarządzającym danym obiektem. Platforma pośredniczy w
        zawarciu umowy i obsłudze płatności.
      </p>

      <h2>2. Rezerwacja</h2>
      <ul>
        <li>Rezerwację uznaje się za zawartą z chwilą zaksięgowania pełnej wpłaty za pobyt.</li>
        <li>Termin jest blokowany na czas płatności ({settings.payments.holdMinutes} minut). Po upływie tego czasu nieopłacona rezerwacja wygasa automatycznie.</li>
        <li>Wartość rezerwacji obejmuje cenę za noce pobytu, opłatę za sprzątanie oraz ewentualne dopłaty wskazane w ofercie.</li>
        <li>Minimalna wartość rezerwacji wynosi {(settings.payments.minBookingAmount / 100).toFixed(0)} zł.</li>
      </ul>

      <h2>3. Płatności</h2>
      <ul>
        <li>Płatności obsługiwane są przez operatora Przelewy24: BLIK, szybkie przelewy bankowe oraz karty Visa i Mastercard.</li>
        <li>Całą wartość pobytu opłaca się online przy rezerwacji — wybierając jedną z udostępnionych metod płatności.</li>
        <li>Rezerwacja jest potwierdzana po zaksięgowaniu pełnej płatności. Termin blokujemy na czas płatności ({settings.payments.holdMinutes} minut).</li>
        <li>Nie przechowujemy kodów BLIK ani danych kart płatniczych — są one przetwarzane wyłącznie przez operatora płatności.</li>
        <li>Potwierdzenie płatności następuje po weryfikacji podpisanego powiadomienia operatora (webhooka).</li>
      </ul>

      <h2>4. Obowiązki gościa</h2>
      <ul>
        <li>Gość zobowiązany jest do przestrzegania zasad pobytu ustalonych dla danego obiektu.</li>
        <li>Liczba osób korzystających z obiektu nie może przekraczać liczby podanej w rezerwacji.</li>
        <li>Gość odpowiada za szkody powstałe z jego winy według zasad określonych przez obiekt.</li>
      </ul>

      <h2>5. Odpowiedzialność</h2>
      <p>
        Platforma dokłada starań, aby informacje o obiektach były aktualne i rzetelne. Opisy, zdjęcia i udogodnienia
        pochodzą od podmiotów zarządzających obiektami i mogą ulec zmianie.
      </p>

      <h2>6. Reklamacje</h2>
      <p>
        Reklamacje należy zgłaszać na adres {settings.brand.email} w terminie 14 dni od zakończenia pobytu. Reklamacje
        rozpatrujemy w ciągu 14 dni od otrzymania zgłoszenia.
      </p>

      <h2>7. Postanowienia końcowe</h2>
      <p>
        W sprawach nieuregulowanych zastosowanie mają przepisy prawa polskiego, w szczególności Kodeksu cywilnego oraz
        ustawy o prawach konsumenta. Zmiany regulaminu wchodzą w życie z chwilą publikacji w serwisie.
      </p>
    </LegalPage>
  );
}
