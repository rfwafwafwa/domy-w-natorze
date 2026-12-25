import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Polityka anulacji i zwrotów",
  description: "Zasady anulowania rezerwacji oraz zwrotów wpłat w platformie Domy w Naturze.",
  alternates: { canonical: "/polityka-anulacji" },
};

export default async function CancellationPage() {
  const settings = await getSettings();
  return (
    <LegalPage title="Polityka anulacji i zwrotów" updatedAt="1 stycznia 2026">
      <p>{settings.payments.refundPolicy}</p>

      <h2>Zasady ogólne</h2>
      <ul>
        <li>Anulowanie bezpłatne do 14 dni przed przyjazdem — zwrot 100% wpłaconej kwoty.</li>
        <li>Od 14 do 7 dni przed przyjazdem — zwrot 50% wpłaconej kwoty.</li>
        <li>Później niż 7 dni przed przyjazdem — wpłata nie podlega zwrotowi.</li>
        <li>Zwrot realizowany jest na rachunek, z którego dokonano płatności, w terminie do 7 dni roboczych.</li>
      </ul>

      <h2>Anulowanie przez obiekt lub platformę</h2>
      <p>
        W przypadku gdy obiekt nie może przyjąć gościa z przyczyn od niego niezależnych, oferujemy zmianę terminu
        lub pełny zwrot wszystkich wpłat.
      </p>

      <h2>Nieopłacone rezerwacje</h2>
      <p>
        Rezerwacja nieopłacona w wyznaczonym czasie ({settings.payments.holdMinutes} minut) wygasa automatycznie,
        a termin wraca do kalendarza dostępności.
      </p>

      <h2>Jak anulować</h2>
      <p>
        Wejdź na stronę swojej rezerwacji (/rezerwacja/numer) i wybierz „Anuluj rezerwację”. Potwierdzenie anulowania
        oraz informację o wysokości zwrotu otrzymasz e-mailem.
      </p>

      <h2>Kontakt</h2>
      <p>
        Pytania dotyczące anulacji i zwrotów kieruj na adres {settings.brand.email} lub telefonicznie: {settings.brand.phone}.
      </p>
    </LegalPage>
  );
}
