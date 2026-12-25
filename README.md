# Domy w Naturze — premium platforma rezerwacyjna domków w Polsce

Kompletna platforma marketplace: piękna strona dla klientów + **cały biznes zarządzany z prywatnego bota Telegram**.
Klient rezerwuje i płaci na stronie, właściciel platformy dodaje domki, ustawia ceny, obsługuje rezerwacje,
płatności i sprawdza statystyki — wszystko z czatu Telegram.

Stack: **Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS 4 + PostgreSQL (Drizzle ORM)**.
Integracje: **Telegram Bot API**, **Przelewy24** (BLIK / szybki przelew online / karty),
OpenStreetMap (mapa lokalizacji na podstronie oferty), Google Analytics (opcjonalnie).

---

## 1. Szybki start

```bash
npm install
cp .env.example .env          # uzupełnij zmienne (patrz niżej)
npx drizzle-kit push          # utworzenie tabel
npm run build && npm run start # produkcyjnie (dev: npm run dev)
```

Po pierwszym wejściu na stronę baza sama uzupełnia się katalogiem startowym (12 domków, udogodnienia,
metody płatności, reguły cenowe, opinie). Ręcznie: `GET /api/telegram/setup?token=<ADMIN_TOKEN>`.

Zdrowie aplikacji: `GET /api/health`.

---

## 2. Zmienne środowiskowe (`.env`)

| Zmienna | Rola |
|---|---|
| `DATABASE_URL` | connection string PostgreSQL (lokalnie lub Supabase) |
| `APP_URL` | publiczny adres aplikacji (linki płatności, webhooki, SEO) |
| `TELEGRAM_BOT_TOKEN` | token bota z @BotFather |
| `TELEGRAM_ADMIN_IDS` | **zatwierdzone** identyfikatory Telegram (np. `123456789,987654321`) |
| `TELEGRAM_WEBHOOK_SECRET` | sekret nagłówka `X-Telegram-Bot-Api-Secret-Token` |
| `P24_MERCHANT_ID`, `P24_API_KEY`, `P24_CRC`, `P24_SANDBOX` | Przelewy24 (produkcja/sandbox) |
| `ADMIN_TOKEN` | token do `/api/telegram/setup` |
| `CRON_SECRET` | sekret dla `/api/cron/reminders` |
| `NEXT_PUBLIC_GA_ID` | Google Analytics 4 |

> **Płatności wymagają kluczy Przelewy24** (`P24_MERCHANT_ID`, `P24_API_KEY`, `P24_CRC`). Bez nich strona
> pokazuje klientowi neutralną informację o chwilowej niedostępności płatności online, a administrator dostaje
> na Telegram alert o braku konfiguracji bramki. Nie ma żadnych elementów testowych ani symulacji płatności.
>
> **Bez tokenu Telegrama** bot nie wyśle wiadomości, ale cała logika (kreator domków, rezerwacje, płatności,
> statystyki) działa i zapisuje dane — powiadomienia trafiają do tabeli `notifications` ze statusem `failed`.

---

## 3. Telegram — panel administratora

1. Utwórz bota w @BotFather i wpisz token do `TELEGRAM_BOT_TOKEN`.
2. Napisz do bota `/id` — bot poda Twój identyfikator (dodaj go do `TELEGRAM_ADMIN_IDS`).
3. Zarejestruj webhook: `GET /api/telegram/setup?token=<ADMIN_TOKEN>` (zwraca też status RLS i liczbę adminów).
4. Wyślij `/start`.

Menu główne: ➕ Dodaj domek · 🏡 Wszystkie domki · 📅 Rezerwacje · 💳 Płatności · 💰 Cenniki · 📊 Statystyki ·
⭐ Opinie · ⚙️ Ustawienia · 🔔 Powiadomienia.

**Dodawanie domku (kreator rozmowy):** nazwa → lokalizacja → opis → cena → cena weekendowa → maks. gości →
sypialnie/łazienki → min. nocy → udogodnienia (przyciski) → zdjęcia (wiele w jednej rozmowie) → podsumowanie →
`✅ OPUBLIKUJ` lub `💾 Zapisz szkic`. Współrzędne i województwo są dobierane automatycznie na podstawie nazwy
miejscowości. Opublikowany domek natychmiast pojawia się na stronie.

**Zarządzanie ofertą:** publikacja/ukrycie, wyróżnienie, cena, cena weekendowa, min. nocy, maks. gości, nazwa,
lokalizacja, opis, dodawanie zdjęć, kalendarz z blokadą terminów, cennik sezonowy (reguły i rabaty), usuwanie.

**Rezerwacje:** nadchodzące / wszystkie / historia / wyszukiwanie; szczegóły z danymi gościa (potrzebnymi do
obsługi pobytu, w tym prywatny adres), kwotą, statusem płatności, historią transakcji; anulowanie (zwalnia termin
w kalendarzu) i ręczne oznaczenie płatności jako otrzymanej.

**Płatności:** przełączniki BLIK / szybki przelew online / karta (WŁĄCZ–WYŁĄCZ działa natychmiast na
stronie), lista oczekujących / opłaconych / nieudanych / zwrotów, ręczne potwierdzenie, zwrot przez API operatora.

**Cenniki:** cena bazowa, weekendowa, reguły sezonowe i rabaty (`Nazwa | od | do | cena`, wartość ujemna = rabat).

**Statystyki:** liczba domków i aktywnych ofert, liczba rezerwacji i nowych (7 dni), przychód dzienny/miesięczny/
roczny/łączny (wyłącznie zrealizowane płatności), prowizje operatorów, oczekujące płatności, wartość rezerwacji
i średnia wartość, najpopularniejsze domki, najczęściej wybierane terminy.

**Ustawienia:** czas blokady terminu na płatność, minimalna kwota rezerwacji, przypomnienia o nieopłaconych
rezerwacjach, podgląd metod płatności. Model płatności: **pełna kwota online przy rezerwacji**.

Bezpieczeństwo: każda aktualizacja jest deduplikowana (`telegram_updates`), a dostęp mają wyłącznie identyfikatory
z `TELEGRAM_ADMIN_IDS` lub zatwierdzone w tabeli `telegram_admins`.

---

## 4. Rezerwacje i płatności

* `POST /api/bookings` — walidacja → wycena → **transakcja z blokadą wiersza domku (`SELECT … FOR UPDATE`)** →
  sprawdzenie kolizji → utworzenie rezerwacji `pending` z blokadą czasową → powiadomienie Telegram →
  automatyczne uruchomienie płatności (zwraca `redirectUrl`).
* **Podwójna rezerwacja jest niemożliwa** nie tylko na poziomie kodu: w PostgreSQL działa ograniczenie
  `EXCLUDE USING gist (property_id WITH =, daterange(check_in, check_out, '[)') WITH &&) WHERE status IN ('pending','confirmed')`
  (tworzone automatycznie, razem z rozszerzeniem `btree_gist`).
* Blokada czasowa: `holdMinutes` (domyślnie 30 minut). Po wygaśnięciu rezerwacja zostaje
  automatycznie oznaczona jako `expired`, a termin wraca do kalendarza (`/api/cron/reminders`, `expireStaleHolds`).
* Ceny: bazowa, weekendowa (pt/sob), reguły sezonowe/świąteczne, nadpisania dzienne (`availability.price_override`),
  rabaty, minimalna liczba nocy, opłata za sprzątanie, minimalna kwota rezerwacji. Klient opłaca całą kwotę online.
* Płatności: `payments` (historia), `payment_events` (idempotencja webhooków), `payment_methods` (przełączniki).
* Webhook Przelewy24: `POST /api/payments/webhook/przelewy24` — weryfikacja podpisu SHA-384 **oraz** dodatkowe
  `transaction/verify` w API operatora. Potwierdzenie wyłącznie na podstawie webhooka (nie przekierowania klienta).
  Powtórne dostarczenie nie księguje płatności dwa razy.
* Zwroty: `payments.refund` + automatyczny zwrot przez API operatora; polityka zwrotów: 100% ≥14 dni, 50% ≥7 dni, 0% później.
* Metody: BLIK (methodId 25), szybki przelew online, karty Visa/Mastercard (methodId 490). Każda metoda ma osobny
  przełącznik WŁĄCZ/WYŁĄCZ — wyłączona znika z formularza rezerwacji.
* Nie zapisujemy kodów BLIK ani danych kart. Do Telegrama trafiają wyłącznie status, kwota, numer rezerwacji i kontekst.

---

## 5. Automatyzacje

| Zdarzenie | Efekt |
|---|---|
| Nowa rezerwacja | powiadomienie Telegram + automatyczny start płatności |
| Płatność opłacona | potwierdzenie rezerwacji (status `paid`), powiadomienie Telegram |
| Płatność nieudana | status `failed`, powiadomienie, możliwość ponowienia z linku rezerwacji |
| Nieopłacona rezerwacja | blokada wygasa automatycznie (`/api/cron/reminders`) |
| Anulowanie | termin natychmiast zwolniony w kalendarzu, zwrot wg polityki |
| Dodanie domku w Telegramie | oferta publikowana na stronie |
| Zmiana ceny w Telegramie | natychmiastowa aktualizacja oferty i wyceny |
| Wyłączenie metody płatności | metoda znika z formularza rezerwacji |
| Nowa opinia | powiadomienie administratora + moderacja w Telegramie |

Cron (np. co 15 minut): `curl -H "x-cron-secret: $CRON_SECRET" https://twojadomena.pl/api/cron/reminders`.

---

## 6. Baza danych

`users`, `owners`, `properties`, `property_images`, `amenities`, `property_amenities`, `bookings`, `availability`,
`pricing_rules`, `payments`, `payment_events`, `payment_methods`, `reviews`, `settings`, `notifications`,
`telegram_admins`, `telegram_sessions`, `telegram_updates` — wszystkie powiązane relacjami (Drizzle `relations`).

Prywatny adres obiektu (`properties.address_private`) **nigdy nie jest publikowany** — trafia wyłącznie do panelu
administratora. Publiczny jest tylko przybliżony obszar (miejscowość, województwo, region, pinezka).

Row Level Security: `src/lib/security.ts` (`applyRowLevelSecurity()`, wywoływane z `/api/telegram/setup`) włącza RLS
na wszystkich tabelach z danymi wrażliwymi i tworzy polityki publicznego odczytu dla opublikowanych ofert/opinii
oraz wstawiania rezerwacji/opinii dla ról `anon`/`authenticated` (Supabase). Własne zapytania aplikacji działają
jako właściciel tabel.

---

## 7. Model marketplace (przygotowanie na przyszłość)

* Tabele `owners` (status `pending`/`approved`/`rejected`, `commission_rate`, `payout_iban`) i `users`
  (role `admin`/`owner`/`customer`) są gotowe na wielu właścicieli.
* `properties.owner_id` (NULL = obiekt platformy) oraz `properties.commission_rate` i `bookings.commission_rate`
  pozwalają rozliczać prowizję 10% / 12% / 15% per rezerwacja.
* `telegram_admins.role` + `owner_id` umożliwiają w przyszłości osobny panel Telegram dla właściciela.
* **Wypłaty dla właścicieli nie są zaimplementowane** — wymagają weryfikacji prawnej i integracji np. z Payouts
  Przelewy24 / Stripe Connect. Architektura (prowizje, IBAN, historia płatności, właściciel per rezerwacja) jest gotowa.

---

## 8. Bezpieczeństwo i porządek prawny

* Sekrety wyłącznie w zmiennych środowiskowych; brak sekretów w kodzie i w repozytorium.
* Webhooki podpisane (P24 SHA-384 + dodatkowe `transaction/verify` w API operatora), idempotentne, z timing-safe
  porównaniem podpisu.
* Walidacja danych wejściowych w API oraz w kreatorze bota; ochrona przed podwójną rezerwacją w bazie.
* RLS + prywatny adres obiektu + brak wrażliwych danych płatniczych w Telegramie.
* Dokumenty: `/regulamin`, `/polityka-anulacji`, `/polityka-prywatnosci` (RODO: administrator, cele, prawa, cookies,
  odbiorcy danych, retencja).
* SEO: metadane per oferta, Open Graph/Twitter, `sitemap.xml`, `robots.txt`, dane strukturalne `LodgingBusiness`
  (≈ Airbnb/Booking), przyjazne adresy URL `/domki/[slug]`, udostępnianie na Facebooku.

---

## 9. Gdzie co jest

```
src/app/                 strony i API (App Router)
  domki/                 katalog + oferta + formularz rezerwacji
  rezerwacja/[code]/     status rezerwacji, ponowienie płatności, anulowanie
  api/                   bookings, quote, payments/*, telegram/*, cron/reminders, reviews, images, availability
src/components/          UI (karty ofert, galeria, formularze, panel płatności)
src/lib/                 logika: properties (wyszukiwarka), pricing (ceny), bookings (rezerwacje),
                         payments (P24), przelewy24 (klient API), notify (Telegram), seed
src/lib/telegram/        bot: api, ui, handler (pełny panel administratora + kreator domków)
src/db/                  schemat i klient Drizzle
```

Interfejs jest w języku polskim, a teksty i waluty są zebrane w komponentach/`lib` — dodanie kolejnego języka
to kwestia dodania słownika `i18n` i włączenia prefiksu ścieżki `/{locale}` w routingu App Routera.

---

## 10. Publikacja na GitHub i praca z innym AI

Repozytorium jest już zainicjowane lokalnie (pierwszy commit na branchu `main`), a `.env` oraz `node_modules`
są w `.gitignore` — do repo trafia tylko kod, `.env.example` i dokumentacja.

### Wypchnięcie na GitHub

1. Na GitHubie: **New repository** → nazwa `domy-w-naturze` → **Private** → bez README, `.gitignore` i licencji
   (te pliki już są w projekcie).
2. W katalogu projektu:

```bash
git remote add origin https://github.com/TWOJ-LOGIN/domy-w-naturze.git
git branch -M main
git push -u origin main
```

GitHub nie przyjmuje już hasła konta — jako „password" podaj **Personal Access Token**
(Settings → Developer settings → Personal access tokens → *Fine-grained*: dostęp do tego repo,
zakres **Contents: Read and write**; albo *Tokens (classic)* z zakresem `repo`).

### Uruchomienie u siebie / w innym narzędziu AI

```bash
git clone https://github.com/TWOJ-LOGIN/domy-w-naturze.git
cd domy-w-naturze
npm install
cp .env.example .env      # ustaw DATABASE_URL (lokalny Postgres lub Supabase)
npx drizzle-kit push      # utworzenie tabel
npm run dev               # http://localhost:3000 (seed katalogu uruchomi się sam)
```

Katalog z danymi startowymi (12 domków) tworzy się automatycznie przy pierwszym wejściu na stronę.
Bot Telegram: uzupełnij `TELEGRAM_BOT_TOKEN` i `TELEGRAM_ADMIN_IDS`, ustaw `APP_URL`, a potem wywołaj
`GET /api/telegram/setup?token=<ADMIN_TOKEN>` (rejestruje webhook i włącza RLS).

### Praca z asystentem AI

- Kontekst projektu dla modeli opisuje **`AGENTS.md`** (stack, struktura, reguły biznesowe, zakazy
  bezpieczeństwa, komendy weryfikacyjne). Większość narzędzi (Cursor, Claude Code, Codex, Copilot) czyta
  ten plik automatycznie.
- Zanim AI zacznie zmiany, każ mu uruchomić: `npx next typegen`, `npm exec tsc -- --noEmit`, `npm run build`.
- Pracuj na branchach: `git checkout -b feat/emaile` → commit → push → Pull Request.
- **Nigdy nie wklejaj do czatu z AI zawartości `.env`** — potrzebne są tylko nazwy zmiennych (są w `.env.example`).

Gotowy prompt startowy:

```
Przeczytaj AGENTS.md i README.md. To platforma rezerwacyjna "Domy w Naturze" (Next.js 16 + Drizzle + PostgreSQL).
Zadanie: <co chcesz zrobić>. Trzymaj się reguł z AGENTS.md (m.in. brak pól na kod BLIK/dane karty,
pełna płatność online, brak podwójnych rezerwacji). Po zmianach uruchom: npx next typegen, tsc --noEmit, npm run build.
```

### Wdrożenie produkcyjne (Vercel)

1. **Add new project** → wskaż repozytorium z GitHuba.
2. W **Environment Variables** ustaw: `DATABASE_URL`, `APP_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_IDS`,
   `TELEGRAM_WEBHOOK_SECRET`, `P24_MERCHANT_ID`, `P24_API_KEY`, `P24_CRC`, `P24_SANDBOX=false`,
   `ADMIN_TOKEN`, `CRON_SECRET`, `NEXT_PUBLIC_GA_ID`.
3. Po pierwszym deployu: `npx drizzle-kit push` (na produkcyjną bazę) oraz
   `GET https://twoja-domena/api/telegram/setup?token=<ADMIN_TOKEN>`.
4. W `vercel.json` (lub w Vercel Cron) ustaw wywołanie `/api/cron/reminders` co 15 minut z nagłówkiem
   `x-cron-secret: <CRON_SECRET>`.
