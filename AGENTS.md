# AGENTS.md — kontekst projektu dla asystentów AI

Ten plik opisuje projekt w formie skróconej, żeby dowolne narzędzie AI (Cursor, Copilot, Claude Code,
Codex, ChatGPT itd.) mogło od razu pracować nad kodem bez czytania całego repozytorium.

## Co to jest

**Domy w Naturze** — polska platforma rezerwacyjna domków premium (Airbnb/Booking dla wyjątkowych miejsc).
Klient rezerwuje i płaci na stronie; **cały biznes jest zarządzany z prywatnego bota Telegram**
(dodawanie domków, zdjęcia, ceny, dostępność, rezerwacje, płatności, statystyki).

## Stack

- **Next.js 16** (App Router, React 19, Server Components) + **TypeScript**
- **Tailwind CSS 4** (design tokens w `src/app/globals.css`, `@theme`)
- **PostgreSQL + Drizzle ORM** (`src/db/schema.ts`, `src/db/index.ts`)
- **Telegram Bot API** (webhook, bez biblioteki — `src/lib/telegram/*`)
- **Przelewy24** (BLIK, szybki przelew, karty) — `src/lib/przelewy24.ts`
- Język interfejsu: **polski** (bez i18n — teksty są w komponentach)

## Struktura

```
src/app/                 strony (App Router) + API routes
  page.tsx               strona główna (hero + wyszukiwarka + sekcje kolekcji)
  domki/                 katalog z filtrami
  domki/[slug]/          oferta domku (galeria, kalendarz, opinie, JSON-LD)
  domki/[slug]/rezerwacja/  formularz rezerwacji (3 kroki)
  rezerwacja/[code]/     status rezerwacji klienta (auto-refresh, płatność, anulowanie)
  regulamin|polityka-*   dokumenty prawne
  api/
    bookings/            POST tworzenie rezerwacji (transakcja + blokada wiersza)
    bookings/cancel/     anulowanie przez gościa
    quote/               wycena (ceny sezonowe/weekend/rabaty/opłaty)
    payments/start/      start płatności Przelewy24
    payments/webhook/przelewy24/  webhook (podpis SHA-384 + verify)
    payments/return/     powrót klienta (weryfikacja w API operatora)
    properties/          wyszukiwarka (filtry, dostępność, sortowanie)
    availability/        kalendarz: zajęte terminy + nadpisania cen
    reviews/             dodanie opinii (moderacja)
    cron/reminders/      zwalnianie wygasłych blokad terminów
    telegram/webhook/    odbiór update'ów bota (przetwarzanie w `after()`)
    telegram/setup/      rejestracja webhooka + seed + RLS
    images/[id]/         serwowanie zdjęć wgranych przez Telegram (base64 z DB)
src/components/          UI (PropertyCard, Gallery, BookingForm, BookingWidget, Filters, ...)
src/lib/
  bookings.ts            tworzenie/anulowanie rezerwacji, hold, infrastruktura DB
  pricing.ts             silnik cen (noc, weekend, sezon, rabat, opłaty)
  payments.ts            startPayment, markPaymentPaid/Failed, webhooki, zwroty
  przelewy24.ts          klient API Przelewy24 (register/verify/refund)
  properties.ts          zapytania katalogu, dostępność, mapa pinezek
  settings.ts            ustawienia platformy (JSONB w tabeli `settings`)
  notify.ts              powiadomienia na Telegram (bez danych wrażliwych)
  seed.ts                dane startowe (12 domków, 18 udogodnień, 3 metody płatności)
  locations.ts           przybliżone współrzędne miejscowości PL (geokodowanie po nazwie)
  security.ts            włączanie RLS + polityki (Supabase)
  telegram/api.ts|ui.ts|handler.ts   bot: menu, kreator domków, panel administracyjny
src/db/schema.ts         wszystkie tabele + relacje
```

## Kluczowe reguły biznesowe

1. **Płatność = pełna kwota online przy rezerwacji.** Nie ma zaliczek ani dopłat (`dueNow === total`).
2. **Metody płatności**: `blik`, `fast_transfer`, `card` — każda z przełącznikiem `is_enabled` w tabeli
   `payment_methods`; wyłączona znika z formularza. Przelew tradycyjny został **usunięty** (nie przywracać
   bez wyraźnej prośby).
3. **Brak podwójnych rezerwacji**: `SELECT … FOR UPDATE` na wierszu domku + ograniczenie PostgreSQL
   `EXCLUDE USING gist` na `daterange(check_in, check_out)` dla statusów `pending|confirmed`
   (`ensureBookingInfrastructure()` w `src/lib/bookings.ts`).
4. **Blokada czasowa** nieopłaconej rezerwacji: `settings.payments.holdMinutes` (domyślnie 30 min);
   po wygaśnięciu `expireStaleHolds()` oznacza rezerwację jako `expired`.
5. **Statusy rezerwacji**: `pending → confirmed → completed`, `cancelled`, `expired`.
   **Statusy płatności**: `unpaid`, `paid`, `refunded`, `partially_refunded`.
6. **Przychód w statystykach** = wyłącznie płatności ze statusem `paid` (nie wartość rezerwacji).
7. **Zdjęcia**: zewnętrzne URL-e (seed) albo base64 z Telegrama (`property_images.data`).
8. **`properties.address_private`** to dane prywatne — nigdy nie publikować na stronie (jest tylko w
   panelu bota i w potwierdzeniu rezerwacji).
9. **SEO**: `LodgingBusiness` JSON-LD na ofercie, `WebSite` na stronie głównej, `sitemap.ts`, `robots.ts`.

## Bezpieczeństwo — czego NIE robić

- **Nie dodawaj pola na kod BLIK ani na dane karty** i nie przesyłaj takich danych na Telegram.
  Kod BLIK jest jednorazową autoryzacją obciążenia rachunku klienta — zbieranie go przez stronę jest
  przestępstwem (art. 286 KK), a dane kart nie mogą opuszczać środowiska operatora (PCI DSS).
  Klient wpisuje kod wyłącznie na stronie Przelewy24; administrator dostaje status, kwotę, metodę
  i numer rezerwacji (`notifyAdmins`) + przyciski „Płatność otrzymana / nieudana".
- Nie commituj sekretów (`.env` jest w `.gitignore`, wzór to `.env.example`).
- Nie ufaj przekierowaniu klienta (`/api/payments/return`) — źródłem prawdy jest webhook + `transaction/verify`.
- Webhooki muszą być idempotentne (`payment_events`).
- Dostęp do bota: whitelist `TELEGRAM_ADMIN_IDS` + tabela `telegram_admins` (`isTelegramAdmin`).
- Nie usuwaj ograniczenia `EXCLUDE` w bazie.

## Komendy

```bash
npm install
cp .env.example .env           # uzupełnij DATABASE_URL i (opcjonalnie) klucze
npx drizzle-kit push           # utworzenie/migracja tabel
npm run dev                    # tryb developerski
npm run build && npm run start # produkcja

npx next typegen               # generator typów tras
npm exec tsc -- --noEmit       # TypeScript (musi przechodzić)
npm run lint                   # ESLint
```

Po każdej zmianie kodu uruchom: `npx next typegen`, `tsc --noEmit`, `npm run build`.

## Stan danych / środowisko

- Seeding jest idempotentny: `ensureSeeded()` woła się przy pierwszym wejściu na stronę główną
  albo przez `GET /api/telegram/setup` (dodatkowo rejestruje webhook i włącza RLS).
- Brak kluczy `P24_*` = płatności online zablokowane (klient dostaje neutralny komunikat,
  administrator alert na Telegram). **Nie ma żadnego trybu demo ani symulacji płatności.**
- Brak `TELEGRAM_BOT_TOKEN` = bot nie wysyła wiadomości, ale logika działa (powiadomienia lądują
  w tabeli `notifications` ze statusem `failed`).

## Znane braki (do zrobienia — patrz README)

- brak e-maili transakcyjnych (potwierdzenia, linki do płatności, przypomnienia),
- sekwencyjne numery rezerwacji (`DW-1000`) i publiczna strona `/rezerwacja/[code]` bez weryfikacji,
- brak rate-limitu na API rezerwacji/opinii,
- brak banera zgód cookies (GA ładuje się od razu),
- zdjęcia z Telegrama trzymane w bazie jako base64 (docelowo Supabase Storage / S3),
- brak panelu właściciela (tabele `owners`/`users` i prowizje gotowe, brak logowania i wypłat),
- brak i18n, brak paginacji katalogu, brak `error.tsx`,
- usunięte na życzenie klienta: mapa Polski (`/mapa`), przelew tradycyjny, zaliczki.
