import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Polityka prywatności i RODO",
  description: "Informacje o administratorze danych, celach przetwarzania i prawach gości platformy Domy w Naturze.",
  alternates: { canonical: "/polityka-prywatnosci" },
};

export default async function PrivacyPage() {
  const settings = await getSettings();
  return (
    <LegalPage title="Polityka prywatności i informacja RODO" updatedAt="1 stycznia 2026">
      <h2>1. Administrator danych</h2>
      <p>
        Administratorem Twoich danych osobowych jest {settings.brand.companyName}, {settings.brand.companyAddress}.
        Kontakt w sprawach ochrony danych: {settings.brand.email}.
      </p>

      <h2>2. Zakres i cel przetwarzania</h2>
      <ul>
        <li>Realizacja rezerwacji i obsługa pobytu — art. 6 ust. 1 lit. b RODO (wykonanie umowy).</li>
        <li>Obsługa płatności i rozliczeń — art. 6 ust. 1 lit. b oraz lit. c RODO (obowiązki podatkowe).</li>
        <li>Kontakt w sprawie rezerwacji (e-mail, telefon) — art. 6 ust. 1 lit. b RODO.</li>
        <li>Statystyka i analityka ruchu (Google Analytics) — art. 6 ust. 1 lit. f RODO (uzasadniony interes).</li>
        <li>Marketing i zgody — art. 6 ust. 1 lit. a RODO, wyłącznie po wyrażeniu zgody.</li>
      </ul>

      <h2>3. Dane, które zbieramy</h2>
      <p>
        Imię i nazwisko, adres e-mail, numer telefonu, termin pobytu, liczba gości, opcjonalne uwagi do rezerwacji oraz
        dane techniczne (adres IP, identyfikatory plików cookies).
      </p>

      <h2>4. Dane płatnicze</h2>
      <p>
        Nie przechowujemy kodów BLIK ani danych kart płatniczych. Płatności obsługiwane są przez operatora
        Przelewy24, który jest odrębnym administratorem danych w zakresie realizacji transakcji.
      </p>

      <h2>5. Odbiorcy danych</h2>
      <ul>
        <li>operator płatności (Przelewy24) — w zakresie realizacji transakcji,</li>
        <li>podmiot zarządzający obiektem — w zakresie obsługi pobytu (imię i nazwisko, termin, liczba gości),</li>
        <li>dostawcy usług IT, hostingu i poczty elektronicznej,</li>
        <li>dostawca narzędzi analitycznych (Google) — w zakresie statystyk ruchu.</li>
      </ul>

      <h2>6. Okres przechowywania</h2>
      <p>
        Dane rezerwacyjne przechowujemy przez 5 lat od zakończenia roku podatkowego, w którym doszło do pobytu
        (obowiązki księgowe). Dane marketingowe do czasu wycofania zgody.
      </p>

      <h2>7. Twoje prawa</h2>
      <ul>
        <li>prawo dostępu do danych i otrzymania kopii,</li>
        <li>prawo do sprostowania, usunięcia i ograniczenia przetwarzania,</li>
        <li>prawo do przenoszenia danych i sprzeciwu wobec przetwarzania,</li>
        <li>prawo do cofnięcia zgody w dowolnym momencie,</li>
        <li>prawo wniesienia skargi do Prezesa Urzędu Ochrony Danych Osobowych.</li>
      </ul>

      <h2>8. Bezpieczeństwo</h2>
      <p>
        Dostęp do panelu administracyjnego chroniony jest listą zatwierdzonych identyfikatorów Telegram oraz
        sekretami przechowywanymi wyłącznie w zmiennych środowiskowych serwera. Baza danych stosuje reguły
        bezpieczeństwa na poziomie wiersza (RLS) oraz szyfrowane połączenia TLS.
      </p>

      <h2>9. Pliki cookies</h2>
      <p>
        Używamy plików cookies niezbędnych do działania serwisu oraz — po wyrażeniu zgody — analitycznych
        (Google Analytics). Możesz zarządzać cookies w ustawieniach przeglądarki.
      </p>
    </LegalPage>
  );
}
