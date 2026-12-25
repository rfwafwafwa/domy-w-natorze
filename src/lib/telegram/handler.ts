import { and, asc, desc, eq, gte, ilike, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  amenities as amenitiesTable,
  availability,
  bookings,
  notifications as notificationsTable,
  paymentMethods,
  payments,
  pricingRules,
  properties,
  propertyAmenities,
  propertyImages,
  reviews,
  telegramUpdates,
} from "@/db/schema";
import { addDays, formatDatePL, nightsList, todayISO } from "@/lib/dates";
import { formatPLN, slugify, truncate } from "@/lib/format";
import { guessLocation, normalizeVoivodeship } from "@/lib/locations";
import { isTelegramAdmin, notifyAdmins } from "@/lib/notify";
import { cancelBooking } from "@/lib/bookings";
import {
  listPayments,
  paymentsAvailable,
  setPaymentMethodEnabled,
  type PaymentMethodRow,
} from "@/lib/payments";
import { getSettings, updateSettings } from "@/lib/settings";
import {
  answerCallbackQuery,
  downloadTelegramFile,
  esc,
} from "@/lib/telegram/api";
import {
  btn,
  editReply,
  getSession,
  kb,
  parseIntSafe,
  parseMoneyToGrosze,
  patchSessionData,
  reply,
  resetSession,
  setSession,
  type Keyboard,
} from "@/lib/telegram/ui";

/* ------------------------------- TYPY ----------------------------------- */

type TgUser = { id: number; first_name?: string; username?: string };
type TgUpdate = {
  update_id: number;
  message?: {
    message_id: number;
    chat: { id: number };
    from?: TgUser;
    text?: string;
    caption?: string;
    photo?: { file_id: string; file_size?: number }[];
  };
  callback_query?: {
    id: string;
    data?: string;
    from: TgUser;
    message?: { message_id: number; chat: { id: number } };
  };
};

type Draft = {
  name?: string;
  locationName?: string;
  addressPrivate?: string | null;
  voivodeship?: string | null;
  region?: string | null;
  description?: string;
  pricePerNight?: number;
  weekendPrice?: number | null;
  maxGuests?: number;
  bedrooms?: number;
  bathrooms?: number;
  minNights?: number;
  cleaningFee?: number;
  petsAllowed?: boolean;
  rules?: string;
  amenities?: string[];
  photos?: string[];
};

/* ------------------------------ MENU GŁÓWNE ------------------------------ */

const MAIN_MENU_KEYBOARD: Keyboard = kb([
  [btn("➕ Dodaj domek", "m:add"), btn("🏡 Wszystkie domki", "m:props:0")],
  [btn("📅 Rezerwacje", "m:bookings"), btn("💳 Płatności", "m:payments")],
  [btn("💰 Cenniki", "m:pricing"), btn("📊 Statystyki", "m:stats")],
  [btn("⭐ Opinie", "m:reviews"), btn("⚙️ Ustawienia", "m:settings")],
  [btn("🔔 Powiadomienia", "m:notifs")],
]);

export async function showMainMenu(chatId: string, messageId?: number, intro?: string) {
  const text =
    `${intro ? `${intro}\n\n` : ""}<b>🏡 DOMY W NATURZE</b>\n<i>Panel administratora</i>\n\n` +
    `Wybierz sekcję:`;
  if (messageId) await editReply(chatId, messageId, text, MAIN_MENU_KEYBOARD);
  else await reply(chatId, text, MAIN_MENU_KEYBOARD);
}

/* ------------------------------ WEJŚCIE --------------------------------- */

export async function handleTelegramUpdate(update: TgUpdate): Promise<void> {
  // idempotencja aktualizacji
  const seen = await db
    .insert(telegramUpdates)
    .values({ updateId: String(update.update_id) })
    .onConflictDoNothing()
    .returning({ updateId: telegramUpdates.updateId });
  if (seen.length === 0) return;

  try {
    if (update.callback_query) {
      await handleCallback(update.callback_query);
    } else if (update.message) {
      await handleMessage(update.message);
    }
  } catch (error) {
    console.error("[telegram] handler error", error);
    const chatId = update.callback_query?.message?.chat.id ?? update.message?.chat.id;
    if (chatId) {
      await reply(String(chatId), "⚠️ Wystąpił błąd. Spróbuj ponownie lub wróć do /menu.");
    }
  }
}

async function handleMessage(message: NonNullable<TgUpdate["message"]>): Promise<void> {
  const chatId = String(message.chat.id);
  const userId = String(message.from?.id ?? "");
  if (!(await isTelegramAdmin(userId))) {
    await reply(chatId, "⛔ Brak dostępu. Ten bot jest prywatnym panelem administratora.");
    return;
  }

  const text = (message.text ?? message.caption ?? "").trim();
  const session = await getSession(chatId, userId);

  if (text.startsWith("/start") || text.startsWith("/menu") || text === "menu") {
    await resetSession(chatId);
    await showMainMenu(chatId, undefined, "Witaj! Zarządzasz całym biznesem z tego czatu.");
    return;
  }
  if (text.startsWith("/pomoc") || text.startsWith("/help")) {
    await reply(
      chatId,
      "<b>Pomoc</b>\n/menu – menu główne\n/anuluj – przerwij bieżącą operację\n\nDodawanie domku: menu ➜ ➕ Dodaj domek i odpowiadaj na pytania bota.",
    );
    return;
  }
  if (text.startsWith("/anuluj") || text === "anuluj") {
    await resetSession(chatId);
    await showMainMenu(chatId, undefined, "Operacja przerwana.");
    return;
  }
  if (text.startsWith("/id")) {
    await reply(chatId, `Twój Telegram ID: <code>${esc(userId)}</code>\nChat ID: <code>${esc(chatId)}</code>`);
    return;
  }

  // zdjęcia w trakcie kreatora lub edycji zdjęć
  if (message.photo && message.photo.length > 0) {
    const fileId = message.photo[message.photo.length - 1]!.file_id;
    if (session.state === "add:photos") {
      const draft = (session.data.draft as Draft) ?? {};
      const photos = [...(draft.photos ?? []), fileId].slice(0, 12);
      await patchSessionData(chatId, { draft: { ...draft, photos } });
      const count = photos.length;
      await reply(
        chatId,
        `📸 Zdjęcie ${count} zapisane. Wyślij kolejne lub zakończ.`,
        kb([[btn("✅ Gotowe – pokaż podsumowanie", "a:photos_done")]]),
      );
      return;
    }
    if (session.state === "photos:edit") {
      const propertyId = String(session.data.propertyId ?? "");
      if (!propertyId) return;
      const file = await downloadTelegramFile(fileId);
      if (!file) {
        await reply(chatId, "⚠️ Nie udało się pobrać zdjęcia z Telegrama.");
        return;
      }
      const countRows = await db
        .select({ c: sql<number>`count(*)::int` })
        .from(propertyImages)
        .where(eq(propertyImages.propertyId, propertyId));
      await db.insert(propertyImages).values({
        propertyId,
        data: file.base64,
        contentType: file.contentType,
        alt: "Zdjęcie domku",
        sortOrder: (countRows[0]?.c ?? 0) + 1,
      });
      await reply(chatId, "📸 Zdjęcie dodane do oferty.", kb([[btn("✅ Zakończ dodawanie zdjęć", "p:view:" + propertyId)]]));
      return;
    }
  }

  await handleStateInput(chatId, userId, session.state, session.data, text);
}

/* ------------------------- OBSŁUGA KROKÓW KREATORA ---------------------- */

async function handleStateInput(
  chatId: string,
  userId: string,
  state: string,
  data: Record<string, unknown>,
  text: string,
): Promise<void> {
  const draft = (data.draft as Draft) ?? {};

  if (state === "add:name") {
    if (text.length < 3) return void (await reply(chatId, "Nazwa jest zbyt krótka. Podaj nazwę domku:"));
    await setSession(chatId, "add:location", { draft: { ...draft, name: text } }, userId);
    await reply(chatId, "📍 Podaj lokalizację w formacie <b>Miejscowość, województwo</b>\nnp. <i>Wetlina, podkarpackie</i>");
    return;
  }

  if (state === "add:location") {
    const [localityRaw, voivRaw] = text.split(",").map((v) => v.trim());
    const locality = localityRaw || text;
    const guessed = guessLocation(locality);
    const voivodeship = normalizeVoivodeship(voivRaw) ?? guessed?.voivodeship ?? null;
    await setSession(
      chatId,
      "add:address",
      {
        draft: {
          ...draft,
          locationName: locality,
          voivodeship,
          region: guessed?.region ?? voivRaw ?? null,
        },
      },
      userId,
    );
    await reply(
      chatId,
      "📌 Podaj <b>dokładny adres</b> obiektu (ulica, numer, kod pocztowy, miejscowość).\n" +
        "Adres jest <b>prywatny</b> – zobaczysz go tylko Ty w panelu i w potwierdzeniu rezerwacji; na stronie nigdy nie jest publikowany.\n\n" +
        "Wpisz <i>pomiń</i>, jeśli chcesz uzupełnić go później.",
    );
    return;
  }

  if (state === "add:address") {
    const skip = /^(pomiń|pomin|skip|-)$/i.test(text.trim());
    await setSession(
      chatId,
      "add:description",
      { draft: { ...draft, addressPrivate: skip ? null : text.trim() } },
      userId,
    );
    await reply(chatId, "📝 Napisz opis domku (2–5 zdań o miejscu, wnętrzu i okolicy):");
    return;
  }

  if (state === "add:description") {
    if (text.length < 20) return void (await reply(chatId, "Opis powinien mieć minimum 20 znaków. Spróbuj ponownie:"));
    await setSession(chatId, "add:price", { draft: { ...draft, description: text } }, userId);
    await reply(chatId, "💰 Podaj cenę za noc w złotówkach (np. <i>750</i>):");
    return;
  }

  if (state === "add:price") {
    const price = parseMoneyToGrosze(text);
    if (!price) return void (await reply(chatId, "Nie rozumiem ceny. Podaj liczbę, np. 750"));
    await setSession(chatId, "add:weekend", { draft: { ...draft, pricePerNight: price } }, userId);
    await reply(
      chatId,
      "🗓️ Cena weekendowa (piątek/sobota) w zł. Wpisz <b>0</b>, aby używać ceny podstawowej:",
    );
    return;
  }

  if (state === "add:weekend") {
    const value = parseMoneyToGrosze(text) ?? 0;
    await setSession(chatId, "add:guests", { draft: { ...draft, weekendPrice: value > 0 ? value : null } }, userId);
    await reply(chatId, "👥 Maksymalna liczba gości:");
    return;
  }

  if (state === "add:guests") {
    const guests = parseIntSafe(text);
    if (!guests || guests < 1 || guests > 30) return void (await reply(chatId, "Podaj liczbę gości od 1 do 30:"));
    await setSession(chatId, "add:rooms", { draft: { ...draft, maxGuests: guests } }, userId);
    await reply(chatId, "🛏️ Podaj liczbę sypialni i łazienek w formacie <b>sypialnie/łazienki</b>, np. <i>2/1</i>:");
    return;
  }

  if (state === "add:rooms") {
    const [bedroomsRaw, bathroomsRaw] = text.split("/").map((v) => parseIntSafe(v));
    const bedrooms = bedroomsRaw && bedroomsRaw > 0 ? bedroomsRaw : 1;
    const bathrooms = bathroomsRaw && bathroomsRaw > 0 ? bathroomsRaw : 1;
    await setSession(chatId, "add:minnights", { draft: { ...draft, bedrooms, bathrooms } }, userId);
    await reply(chatId, "📆 Minimalna liczba nocy (np. <i>2</i>):");
    return;
  }

  if (state === "add:minnights") {
    const minNights = parseIntSafe(text) ?? 2;
    await setSession(chatId, "add:cleanfee", { draft: { ...draft, minNights: Math.max(1, minNights) } }, userId);
    await reply(
      chatId,
      "🧹 Opłata za sprzątanie w zł (doliczana jednorazowo do rezerwacji). Wpisz <b>0</b>, jeśli jej nie pobierasz:",
    );
    return;
  }

  if (state === "add:cleanfee") {
    const fee = parseMoneyToGrosze(text) ?? 0;
    const next: Draft = { ...draft, cleaningFee: fee, amenities: draft.amenities ?? [] };
    await setSession(chatId, "add:amenities", { draft: next }, userId);
    await reply(chatId, "✨ Wybierz udogodnienia (kliknij, aby zaznaczyć):", await amenitiesKeyboard(next.amenities ?? []));
    return;
  }

  if (state === "set:holdMinutes" || state === "set:minAmount") {
    const value = parseIntSafe(text);
    if (value === null || value < 0) return void (await reply(chatId, "Podaj poprawną liczbę:"));
    if (state === "set:holdMinutes") {
      await updateSettings({ payments: { holdMinutes: Math.max(5, value) } });
    } else {
      await updateSettings({ payments: { minBookingAmount: value * 100 } });
    }
    await resetSession(chatId);
    await showSettings(chatId, undefined, "✅ Zapisano ustawienie.");
    return;
  }

  if (
    state === "edit:price" ||
    state === "edit:weekend" ||
    state === "edit:minnights" ||
    state === "edit:guests" ||
    state === "edit:name" ||
    state === "edit:loc" ||
    state === "edit:desc" ||
    state === "edit:addr" ||
    state === "edit:cleanfee" ||
    state === "edit:petfee" ||
    state === "edit:rules" ||
    state === "edit:checkin" ||
    state === "edit:checkout" ||
    state === "edit:beds" ||
    state === "edit:commission"
  ) {
    const propertyId = String(data.propertyId ?? "");
    if (!propertyId) return void (await resetSession(chatId));
    const patch: Record<string, unknown> = { updatedAt: new Date() };

    if (state === "edit:price") {
      const price = parseMoneyToGrosze(text);
      if (!price) return void (await reply(chatId, "Podaj poprawną cenę, np. 750"));
      patch.pricePerNight = price;
    } else if (state === "edit:weekend") {
      const price = parseMoneyToGrosze(text) ?? 0;
      patch.weekendPrice = price > 0 ? price : null;
    } else if (state === "edit:minnights") {
      patch.minNights = Math.max(1, parseIntSafe(text) ?? 2);
    } else if (state === "edit:guests") {
      patch.maxGuests = Math.max(1, parseIntSafe(text) ?? 2);
    } else if (state === "edit:name") {
      if (text.length < 3) return void (await reply(chatId, "Nazwa zbyt krótka."));
      patch.name = text;
    } else if (state === "edit:loc") {
      const [locality] = text.split(",").map((v) => v.trim());
      patch.locationName = locality || text;
      const guessed = guessLocation(locality || text);
      if (guessed) {
        patch.lat = guessed.lat;
        patch.lng = guessed.lng;
        patch.region = guessed.region;
        patch.voivodeship = guessed.voivodeship;
      }
    } else if (state === "edit:desc") {
      if (text.length < 20) return void (await reply(chatId, "Opis zbyt krótki (min. 20 znaków)."));
      patch.description = text;
    } else if (state === "edit:addr") {
      const skip = /^(pomiń|pomin|skip|-)$/i.test(text.trim());
      patch.addressPrivate = skip ? null : text.trim();
    } else if (state === "edit:cleanfee") {
      patch.cleaningFee = parseMoneyToGrosze(text) ?? 0;
    } else if (state === "edit:petfee") {
      patch.petFee = parseMoneyToGrosze(text) ?? 0;
    } else if (state === "edit:rules") {
      const clear = /^(pomiń|pomin|skip|-)$/i.test(text.trim());
      patch.rules = clear ? null : text.trim();
    } else if (state === "edit:checkin") {
      if (!/^([01]?\d|2[0-3])[:.]([0-5]\d)$/.test(text.trim())) {
        return void (await reply(chatId, "Podaj godzinę w formacie <b>15:00</b>:"));
      }
      patch.checkInTime = text.trim().replace(".", ":");
    } else if (state === "edit:checkout") {
      if (!/^([01]?\d|2[0-3])[:.]([0-5]\d)$/.test(text.trim())) {
        return void (await reply(chatId, "Podaj godzinę w formacie <b>11:00</b>:"));
      }
      patch.checkOutTime = text.trim().replace(".", ":");
    } else if (state === "edit:beds") {
      const [bedroomsRaw, bathroomsRaw] = text.split("/").map((v) => parseIntSafe(v));
      patch.bedrooms = bedroomsRaw && bedroomsRaw > 0 ? bedroomsRaw : 1;
      patch.bathrooms = bathroomsRaw && bathroomsRaw > 0 ? bathroomsRaw : 1;
    } else if (state === "edit:commission") {
      const value = parseIntSafe(text);
      if (value === null || value < 0 || value > 60) {
        return void (await reply(chatId, "Podaj prowizję platformy w procentach (0–60):"));
      }
      patch.commissionRate = value;
    }

    await db.update(properties).set(patch as never).where(eq(properties.id, propertyId));
    await resetSession(chatId);
    await reply(chatId, "✅ Zapisano zmianę.", kb([[btn("🔙 Wróć do oferty", `p:view:${propertyId}`)]]));
    return;
  }

  if (state === "block:dates:<id>" || state.startsWith("block:dates")) {
    const propertyId = String(data.propertyId ?? "");
    const match = text.match(/(\d{4}-\d{2}-\d{2}).*?(\d{4}-\d{2}-\d{2})/);
    if (!match || !propertyId) {
      return void (await reply(chatId, "Podaj zakres w formacie <b>2026-07-01 2026-07-05</b>"));
    }
    const dates = nightsList(match[1]!, match[2]!);
    if (dates.length === 0) return void (await reply(chatId, "Zakres jest pusty."));
    for (const date of dates) {
      await db
        .insert(availability)
        .values({ propertyId, date, status: "blocked", note: "Blokada z Telegrama" })
        .onConflictDoUpdate({
          target: [availability.propertyId, availability.date],
          set: { status: "blocked", note: "Blokada z Telegrama" },
        });
    }
    await resetSession(chatId);
    await reply(chatId, `🚫 Zablokowano ${dates.length} nocy.`, kb([[btn("🔙 Wróć do oferty", `p:view:${propertyId}`)]]));
    return;
  }

  if (state === "rule:new") {
    const propertyId = String(data.propertyId ?? "");
    const parts = text.split("|").map((v) => v.trim());
    if (parts.length < 4 || !propertyId) {
      return void (
        await reply(chatId, "Format: <b>Nazwa | od | do | cena</b>\nNp. <i>Wakacje 2026 | 2026-06-20 | 2026-09-01 | 950</i>\nDla rabatu podaj ujemną wartość, np. <i>-15</i> (rabat 15%).")
      );
    }
    const [name, from, to, valueRaw] = parts as [string, string, string, string];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      return void (await reply(chatId, "Daty muszą być w formacie RRRR-MM-DD."));
    }
    const value = Number(valueRaw.replace(",", ".").replace("zł", ""));
    const isDiscount = value < 0;
    await db.insert(pricingRules).values({
      propertyId,
      name,
      type: isDiscount ? "discount" : "seasonal",
      dateFrom: from,
      dateTo: to,
      pricePerNight: isDiscount ? null : Math.round(value * 100),
      discountPercent: isDiscount ? Math.min(90, Math.abs(Math.round(value))) : null,
      priority: 10,
      isActive: true,
    });
    await resetSession(chatId);
    await reply(chatId, "✅ Dodano regułę cenową.", kb([[btn("🔙 Cennik domku", `p:pick:${propertyId}:pricing`)]]));
    return;
  }

  if (state === "booking:search") {
    const found = await db
      .select({ code: bookings.code, guestName: bookings.guestName, checkIn: bookings.checkIn, status: bookings.status })
      .from(bookings)
      .where(
        sql`${bookings.code} ilike ${`%${text}%`} or ${bookings.guestName} ilike ${`%${text}%`} or ${bookings.guestEmail} ilike ${`%${text}%`}`,
      )
      .orderBy(desc(bookings.createdAt))
      .limit(10);
    await resetSession(chatId);
    if (found.length === 0) {
      await reply(chatId, "Brak wyników.", kb([[btn("🔙 Rezerwacje", "m:bookings")]]));
      return;
    }
    await reply(
      chatId,
      `🔎 Znaleziono ${found.length} rezerwacji. Wybierz:`,
      kb(found.map((b) => [btn(`${b.code} · ${b.guestName} · ${formatDatePL(b.checkIn)}`, `b:view:${b.code}`)])),
    );
    return;
  }

  await reply(chatId, "Nie jestem pewien, czego oczekujesz. Użyj /menu, aby wrócić do panelu.");
}

/* ------------------------------ KLAWIATURY ------------------------------- */

async function allAmenityRows() {
  return db.select().from(amenitiesTable).orderBy(amenitiesTable.sortOrder);
}

async function amenitiesKeyboard(selected: string[]): Promise<Keyboard> {
  const rows = await allAmenityRows();
  const buttons = rows.map((a) =>
    btn(`${selected.includes(a.key) ? "✅" : "⬜"} ${a.label}`, `a:t:${a.key}`),
  );
  const pairs: ReturnType<typeof btn>[][] = [];
  for (let i = 0; i < buttons.length; i += 2) pairs.push(buttons.slice(i, i + 2));
  pairs.push([btn("➡️ Dalej – zdjęcia", "a:done")]);
  return kb(pairs);
}

/* ------------------------------ CALLBACKI -------------------------------- */

async function handleCallback(cq: NonNullable<TgUpdate["callback_query"]>): Promise<void> {
  const chatId = String(cq.message?.chat.id ?? cq.from.id);
  const messageId = cq.message?.message_id;
  const userId = String(cq.from.id);
  const data = cq.data ?? "";
  await answerCallbackQuery(cq.id);

  if (!(await isTelegramAdmin(userId))) {
    await reply(chatId, "⛔ Brak dostępu.");
    return;
  }

  const session = await getSession(chatId, userId);

  // --- nawigacja główna ---
  if (data === "m:menu") return void (await resetSession(chatId).then(() => showMainMenu(chatId, messageId)));
  if (data === "m:add") return void (await startAddProperty(chatId, userId));
  if (data.startsWith("m:props:")) return void (await showPropertiesList(chatId, messageId, Number(data.split(":")[2] ?? 0)));
  if (data === "m:bookings") return void (await showBookingsMenu(chatId, messageId));
  if (data === "m:payments") return void (await showPaymentsMenu(chatId, messageId));
  if (data === "m:pricing") return void (await showPricingPicker(chatId, messageId, "pricing"));
  if (data === "m:stats") return void (await showStats(chatId, messageId));
  if (data === "m:reviews") return void (await showReviews(chatId, messageId));
  if (data === "m:settings") return void (await showSettings(chatId, messageId));
  if (data === "m:notifs") return void (await showNotifications(chatId, messageId));

  // --- kreator dodawania: udogodnienia / zdjęcia ---
  if (data.startsWith("a:t:")) {
    const key = data.slice(4);
    const draft = (session.data.draft as Draft) ?? {};
    const list = draft.amenities ?? [];
    const next = list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
    await patchSessionData(chatId, { draft: { ...draft, amenities: next } });
    if (messageId) await editReply(chatId, messageId, "✨ Wybierz udogodnienia (kliknij, aby zaznaczyć):", await amenitiesKeyboard(next));
    return;
  }
  if (data === "a:done") {
    const draft = (session.data.draft as Draft) ?? {};
    await setSession(chatId, "add:photos", { draft: { ...draft, photos: [] } }, userId);
    const photosText =
      "📸 Wyślij zdjęcia domku (możesz wysłać wiele w jednej wiadomości lub kolejno).\nGdy skończysz, kliknij <b>Gotowe</b>.";
    const photosKeyboard = kb([[btn("✅ Gotowe", "a:photos_skip")], [btn("⏭️ Pomiń zdjęcia", "a:photos_skip")]]);
    if (messageId) await editReply(chatId, messageId, photosText, photosKeyboard);
    else await reply(chatId, photosText, photosKeyboard);
    return;
  }
  if (data === "a:photos_skip" || data === "a:photos_done") {
    return void (await showDraftSummary(chatId, userId));
  }
  if (data === "a:publish" || data === "a:draft") {
    return void (await saveDraftAsProperty(chatId, userId, data === "a:publish" ? "published" : "draft"));
  }
  if (data === "a:editname") {
    await setSession(chatId, "add:name", { draft: ((session.data.draft as Draft) ?? {}) }, userId);
    await reply(chatId, "Podaj nową nazwę domku:");
    return;
  }
  if (data === "a:cancel") {
    await resetSession(chatId);
    await showMainMenu(chatId, undefined, "Tworzenie oferty przerwane.");
    return;
  }

  // --- lista i szczegóły domków ---
  if (data.startsWith("p:view:")) return void (await showProperty(chatId, messageId, data.slice(7)));
  if (data.startsWith("p:pub:")) {
    await db.update(properties).set({ status: "published", updatedAt: new Date() }).where(eq(properties.id, data.slice(6)));
    return void (await showProperty(chatId, messageId, data.slice(6), "✅ Oferta opublikowana."));
  }
  if (data.startsWith("p:hide:")) {
    await db.update(properties).set({ status: "hidden", updatedAt: new Date() }).where(eq(properties.id, data.slice(7)));
    return void (await showProperty(chatId, messageId, data.slice(7), "🙈 Oferta ukryta."));
  }
  if (data.startsWith("p:feat:")) {
    const id = data.slice(7);
    const rows = await db.select({ isFeatured: properties.isFeatured }).from(properties).where(eq(properties.id, id)).limit(1);
    await db.update(properties).set({ isFeatured: !rows[0]?.isFeatured }).where(eq(properties.id, id));
    return void (await showProperty(chatId, messageId, id, "⭐ Zmieniono wyróżnienie."));
  }
  if (data.startsWith("p:del:")) {
    const id = data.slice(6);
    return void (
      await editReply(
        chatId,
        messageId!,
        "⚠️ <b>Usunąć domek?</b>\nOperacja jest nieodwracalna – usunięte zostaną zdjęcia, cennik i kalendarz.",
        kb([[btn("🗑️ Tak, usuń", `p:delok:${id}`), btn("↩️ Nie", `p:view:${id}`)]]),
      )
    );
  }
  if (data.startsWith("p:delok:")) {
    const id = data.slice(9);
    const existing = await db.select({ c: sql<number>`count(*)::int` }).from(bookings).where(eq(bookings.propertyId, id));
    if ((existing[0]?.c ?? 0) > 0) {
      await db.update(properties).set({ status: "hidden" }).where(eq(properties.id, id));
      await showProperty(chatId, messageId, id, "⚠️ Domek ma rezerwacje – zamiast usunięcia został ukryty.");
      return;
    }
    await db.delete(properties).where(eq(properties.id, id));
    return void (await showPropertiesList(chatId, messageId, 0, "🗑️ Domek usunięty."));
  }
  if (data.startsWith("p:price:")) {
    const id = data.slice(8);
    await setSession(chatId, "edit:price", { propertyId: id }, userId);
    await reply(chatId, "💰 Podaj nową cenę za noc w zł:");
    return;
  }
  if (data.startsWith("p:wprice:")) {
    const id = data.slice(9);
    await setSession(chatId, "edit:weekend", { propertyId: id }, userId);
    await reply(chatId, "🗓️ Podaj cenę weekendową w zł (0 = brak):");
    return;
  }
  if (data.startsWith("p:minnights:")) {
    const id = data.slice(12);
    await setSession(chatId, "edit:minnights", { propertyId: id }, userId);
    await reply(chatId, "📆 Podaj minimalną liczbę nocy:");
    return;
  }
  if (data.startsWith("p:guests:")) {
    const id = data.slice(9);
    await setSession(chatId, "edit:guests", { propertyId: id }, userId);
    await reply(chatId, "👥 Podaj maksymalną liczbę gości:");
    return;
  }
  if (data.startsWith("p:name:")) {
    const id = data.slice(7);
    await setSession(chatId, "edit:name", { propertyId: id }, userId);
    await reply(chatId, "✏️ Podaj nową nazwę domku:");
    return;
  }
  if (data.startsWith("p:loc:")) {
    const id = data.slice(6);
    await setSession(chatId, "edit:loc", { propertyId: id }, userId);
    await reply(chatId, "📍 Podaj nową lokalizację (Miejscowość, województwo):");
    return;
  }
  if (data.startsWith("p:desc:")) {
    const id = data.slice(7);
    await setSession(chatId, "edit:desc", { propertyId: id }, userId);
    await reply(chatId, "📝 Podaj nowy opis:");
    return;
  }
  if (data.startsWith("p:addr:")) {
    const id = data.slice(7);
    await setSession(chatId, "edit:addr", { propertyId: id }, userId);
    await reply(
      chatId,
      "📌 Podaj dokładny adres obiektu (prywatny – widoczny tylko w panelu i w potwierdzeniu rezerwacji).\nWpisz <i>pomiń</i>, aby usunąć adres.",
    );
    return;
  }
  if (data.startsWith("p:cleanfee:")) {
    const id = data.slice(11);
    await setSession(chatId, "edit:cleanfee", { propertyId: id }, userId);
    await reply(chatId, "🧹 Podaj opłatę za sprzątanie w zł (0 = brak opłaty):");
    return;
  }
  if (data.startsWith("p:petfee:")) {
    const id = data.slice(9);
    await setSession(chatId, "edit:petfee", { propertyId: id }, userId);
    await reply(chatId, "🐾 Podaj opłatę za zwierzę (za pobyt) w zł (0 = brak opłaty):");
    return;
  }
  if (data.startsWith("p:rules:")) {
    const id = data.slice(8);
    await setSession(chatId, "edit:rules", { propertyId: id }, userId);
    await reply(chatId, "📋 Podaj zasady pobytu (jedna wiadomość). Wpisz <i>pomiń</i>, aby usunąć zasady.");
    return;
  }
  if (data.startsWith("p:checkin:")) {
    const id = data.slice(10);
    await setSession(chatId, "edit:checkin", { propertyId: id }, userId);
    await reply(chatId, "🕒 Od której godziny obowiązuje zameldowanie? Format <b>15:00</b>:");
    return;
  }
  if (data.startsWith("p:checkout:")) {
    const id = data.slice(11);
    await setSession(chatId, "edit:checkout", { propertyId: id }, userId);
    await reply(chatId, "🕚 Do której godziny obowiązuje wymeldowanie? Format <b>11:00</b>:");
    return;
  }
  if (data.startsWith("p:beds:")) {
    const id = data.slice(7);
    await setSession(chatId, "edit:beds", { propertyId: id }, userId);
    await reply(chatId, "🛏️ Podaj liczbę sypialni i łazienek w formacie <b>sypialnie/łazienki</b>, np. <i>2/1</i>:");
    return;
  }
  if (data.startsWith("p:commission:")) {
    const id = data.slice(13);
    await setSession(chatId, "edit:commission", { propertyId: id }, userId);
    await reply(chatId, "💼 Podaj prowizję platformy dla tej oferty w procentach (np. <i>12</i>):");
    return;
  }
  if (data.startsWith("p:pets:")) {
    const id = data.slice(7);
    const rows = await db.select({ petsAllowed: properties.petsAllowed }).from(properties).where(eq(properties.id, id)).limit(1);
    const next = !rows[0]?.petsAllowed;
    await db
      .update(properties)
      .set({ petsAllowed: next, updatedAt: new Date() })
      .where(eq(properties.id, id));
    await showProperty(chatId, messageId, id, next ? "🐾 Zwierzęta akceptowane." : "🚫 Zwierzęta nie są akceptowane.");
    return;
  }
  if (data.startsWith("p:photos:")) {
    return void (await showPhotoManager(chatId, messageId, data.slice(9)));
  }
  if (data.startsWith("p:photoadd:")) {
    const id = data.slice(11);
    await setSession(chatId, "photos:edit", { propertyId: id }, userId);
    await reply(
      chatId,
      "📸 Wyślij zdjęcia do dodania – możesz wysłać wiele w jednej wiadomości lub kolejno.\nGdy skończysz, kliknij <b>Zakończ</b>.",
      kb([[btn("✅ Zakończ dodawanie zdjęć", `p:photos:${id}`)]]),
    );
    return;
  }
  if (data.startsWith("p:photocover:")) {
    const [, , photoId, propertyId] = data.split(":");
    if (photoId && propertyId) {
      const rows = await db
        .select({ sortOrder: propertyImages.sortOrder })
        .from(propertyImages)
        .where(eq(propertyImages.propertyId, propertyId));
      const min = rows.reduce((acc, r) => Math.min(acc, r.sortOrder), Number.MAX_SAFE_INTEGER);
      await db
        .update(propertyImages)
        .set({ sortOrder: Number.isFinite(min) ? min - 1 : 0 })
        .where(eq(propertyImages.id, photoId));
    }
    return void (await showPhotoManager(chatId, messageId, propertyId ?? "", "⭐ Zdjęcie ustawione jako główne."));
  }
  if (data.startsWith("p:photodel:")) {
    const [, , photoId, propertyId] = data.split(":");
    if (photoId) await db.delete(propertyImages).where(eq(propertyImages.id, photoId));
    return void (await showPhotoManager(chatId, messageId, propertyId ?? "", "🗑️ Zdjęcie usunięte."));
  }
  if (data.startsWith("p:cal:")) return void (await showCalendar(chatId, messageId, data.slice(6)));
  if (data.startsWith("p:block:")) {
    const id = data.slice(8);
    await setSession(chatId, "block:dates", { propertyId: id }, userId);
    await reply(chatId, "🚫 Podaj zakres do zablokowania: <b>2026-07-01 2026-07-05</b>");
    return;
  }
  if (data.startsWith("p:pick:")) {
    const [, , id, action] = data.split(":");
    if (!id) return;
    if (action === "pricing") return void (await showPropertyPricing(chatId, messageId, id));
    return void (await showProperty(chatId, messageId, id));
  }
  if (data.startsWith("p:rule:")) {
    const id = data.slice(7);
    await setSession(chatId, "rule:new", { propertyId: id }, userId);
    await reply(
      chatId,
      "<b>Nowa reguła cenowa</b>\nFormat: <b>Nazwa | od | do | cena</b>\nNp. <i>Wakacje 2026 | 2026-06-20 | 2026-09-01 | 950</i>\nRabat: <i>Zima -15% | 2026-01-01 | 2026-03-01 | -15</i>",
    );
    return;
  }
  if (data.startsWith("p:ruledel:")) {
    const [, , ruleId, propertyId] = data.split(":");
    if (ruleId) await db.delete(pricingRules).where(eq(pricingRules.id, ruleId));
    return void (await showPropertyPricing(chatId, messageId, propertyId ?? "", "🗑️ Reguła usunięta."));
  }

  // --- rezerwacje ---
  if (data.startsWith("b:list:")) {
    const [, , filter, page] = data.split(":");
    return void (await showBookingsList(chatId, messageId, filter ?? "upcoming", Number(page ?? 0)));
  }
  if (data === "b:search") {
    await setSession(chatId, "booking:search", {}, userId);
    await reply(chatId, "🔎 Wpisz numer rezerwacji, nazwisko lub e-mail:");
    return;
  }
  if (data.startsWith("b:view:")) return void (await showBooking(chatId, messageId, data.slice(7)));
  if (data.startsWith("b:cancel:")) {
    const code = data.slice(9);
    const result = await cancelBooking(code, "Anulowana przez administratora (Telegram)", true);
    if (!result.ok) return void (await reply(chatId, `⚠️ ${result.error}`));
    await showBooking(chatId, messageId, code, "❌ Rezerwacja anulowana, termin zwolniony w kalendarzu.");
    return;
  }
  if (data.startsWith("b:paid:")) {
    const code = data.slice(7);
    await markBookingPaidManually(code);
    return void (await showBooking(chatId, messageId, code, "✅ Rezerwacja oznaczona jako opłacona."));
  }

  // --- płatności ---
  if (data === "pay:methods") return void (await showPaymentMethods(chatId, messageId));
  if (data.startsWith("pm:t:")) {
    const key = data.slice(5);
    const rows = await db.select().from(paymentMethods).where(eq(paymentMethods.key, key)).limit(1);
    const current = rows[0];
    if (!current) return;
    const updated = await setPaymentMethodEnabled(key, !current.isEnabled);
    await showPaymentMethods(chatId, messageId, `${updated?.isEnabled ? "✅ WŁĄCZONO" : "🚫 WYŁĄCZONO"}: ${current.label}`);
    return;
  }
  if (data.startsWith("pay:list:")) {
    const [, , status, page] = data.split(":");
    return void (await showPaymentsList(chatId, messageId, status ?? "pending", Number(page ?? 0)));
  }
  if (data.startsWith("pay:view:")) return void (await showPayment(chatId, messageId, data.slice(9)));
  if (data.startsWith("pay:mark:")) {
    const orderRef = data.slice(9);
    await markPaymentPaidManually(orderRef);
    return void (await showPayment(chatId, messageId, orderRef, "✅ Płatność oznaczona jako otrzymana – klient widzi status OPŁACONA."));
  }
  if (data.startsWith("pay:fail:")) {
    const orderRef = data.slice(9);
    const { markPaymentFailed } = await import("@/lib/payments");
    await markPaymentFailed(orderRef, { reportedBy: "admin" });
    return void (await showPayment(chatId, messageId, orderRef, "❌ Płatność oznaczona jako nieudana – klient może zapłacić ponownie."));
  }
  if (data.startsWith("pay:refund:")) {
    const orderRef = data.slice(11);
    const { refundPayment } = await import("@/lib/payments");
    const rows = await db.select().from(payments).where(eq(payments.orderRef, orderRef)).limit(1);
    if (rows[0]) await refundPayment(rows[0].id);
    return void (await showPayment(chatId, messageId, orderRef, "↩️ Zwrot zlecony."));
  }

  // --- opinie ---
  if (data.startsWith("r:ok:") || data.startsWith("r:no:")) {
    const id = data.split(":")[2];
    const status = data.startsWith("r:ok:") ? "published" : "rejected";
    if (id) {
      await db.update(reviews).set({ status }).where(eq(reviews.id, id));
      if (status === "published") {
        const rows = await db.select().from(reviews).where(eq(reviews.id, id)).limit(1);
        const review = rows[0];
        if (review) {
          const agg = await db.execute<{ avg: number; cnt: number }>(
            sql`select coalesce(avg(rating),0)::float as avg, count(*)::int as cnt from reviews where property_id = ${review.propertyId} and status = 'published'`,
          );
          await db
            .update(properties)
            .set({
              ratingAvg: Number(agg.rows[0]?.avg ?? 0),
              ratingCount: Number(agg.rows[0]?.cnt ?? 0),
            })
            .where(eq(properties.id, review.propertyId));
        }
      }
    }
    return void (await showReviews(chatId, messageId, "✅ Opinia zaakceptowana."));
  }

  // --- ustawienia ---
  if (data.startsWith("s:t:")) {
    const flag = data.slice(4);
    const settings = await getSettings();
    if (flag === "remindersEnabled") {
      await updateSettings({ payments: { remindersEnabled: !settings.payments.remindersEnabled } });
    }
    return void (await showSettings(chatId, messageId, "✅ Zapisano."));
  }
  if (data.startsWith("s:set:")) {
    const key = data.slice(6);
    const map: Record<string, string> = {
      holdMinutes: "set:holdMinutes",
      minAmount: "set:minAmount",
    };
    const state = map[key];
    if (!state) return;
    await setSession(chatId, state, {}, userId);
    const prompts: Record<string, string> = {
      holdMinutes: "⏳ Ile minut ma trwać blokada terminu na czas płatności?",
      minAmount: "💵 Minimalna kwota rezerwacji w zł:",
    };
    await reply(chatId, prompts[key] ?? "Podaj wartość:");
    return;
  }

  await reply(chatId, "Nieznana komenda. Użyj /menu.");
}

/* --------------------------- KREATOR: START ------------------------------ */

async function startAddProperty(chatId: string, userId: string) {
  await setSession(chatId, "add:name", { draft: {} as Draft }, userId);
  await reply(
    chatId,
    "➕ <b>NOWY DOMEK</b>\n\nKrok 1/9 – podaj <b>nazwę</b> domku, np. <i>Leśna Przystań</i>.\n\nMożesz w każdej chwili przerwać komendą /anuluj.",
  );
}

async function showDraftSummary(chatId: string, userId: string) {
  const session = await getSession(chatId, userId);
  const draft = (session.data.draft as Draft) ?? {};
  const amenitiesRows = await allAmenityRows();
  const amenityLabels = (draft.amenities ?? [])
    .map((key) => amenitiesRows.find((a) => a.key === key)?.label ?? key)
    .join(", ");

  const text = [
    "📋 <b>PODSUMOWANIE OFERTY</b>",
    "",
    `🏡 Nazwa: <b>${esc(draft.name ?? "–")}</b>`,
    `📍 Lokalizacja: ${esc(draft.locationName ?? "–")}${draft.voivodeship ? ` (${esc(draft.voivodeship)})` : ""}`,
    `📌 Adres (prywatny): ${esc(draft.addressPrivate ?? "—")}`,
    `📝 Opis: ${esc(truncate(draft.description ?? "–", 220))}`,
    `💰 Cena za noc: <b>${formatPLN(draft.pricePerNight ?? 0)}</b>`,
    `🗓️ Cena weekendowa: ${draft.weekendPrice ? formatPLN(draft.weekendPrice) : "–"}`,
    `🧹 Opłata za sprzątanie: ${draft.cleaningFee ? formatPLN(draft.cleaningFee) : "brak"}`,
    `👥 Maks. gości: ${draft.maxGuests ?? "–"}`,
    `🛏️ Sypialnie / łazienki: ${draft.bedrooms ?? 1} / ${draft.bathrooms ?? 1}`,
    `📆 Min. nocy: ${draft.minNights ?? 2}`,
    `✨ Udogodnienia: ${esc(amenityLabels || "–")}`,
    `📸 Zdjęcia: ${draft.photos?.length ?? 0}`,
    "",
    "Opublikować ofertę na stronie?",
  ].join("\n");

  await reply(
    chatId,
    text,
    kb([
      [btn("✅ OPUBLIKUJ", "a:publish"), btn("💾 Zapisz szkic", "a:draft")],
      [btn("✏️ Zmień nazwę", "a:editname"), btn("🗑️ Anuluj", "a:cancel")],
    ]),
  );
}

function uniqueSlug(base: string): string {
  return `${slugify(base)}-${Math.random().toString(36).slice(2, 6)}`;
}

async function saveDraftAsProperty(chatId: string, userId: string, status: "published" | "draft") {
  const session = await getSession(chatId, userId);
  const draft = (session.data.draft as Draft) ?? {};
  if (!draft.name || !draft.locationName || !draft.pricePerNight) {
    await reply(chatId, "⚠️ Brakuje danych. Uruchom kreator ponownie: /menu ➜ ➜ Dodaj domek.");
    await resetSession(chatId);
    return;
  }
  const settings = await getSettings();
  const guessed = guessLocation(draft.locationName);

  const inserted = await db
    .insert(properties)
    .values({
      slug: uniqueSlug(draft.name),
      name: draft.name,
      shortDescription: truncate(draft.description ?? "", 180),
      description: draft.description ?? "",
      locationName: draft.locationName,
      addressPrivate: draft.addressPrivate ?? null,
      region: draft.region ?? guessed?.region ?? null,
      voivodeship: draft.voivodeship ?? guessed?.voivodeship ?? null,
      lat: guessed?.lat ?? null,
      lng: guessed?.lng ?? null,
      pricePerNight: draft.pricePerNight,
      weekendPrice: draft.weekendPrice ?? null,
      maxGuests: draft.maxGuests ?? 4,
      bedrooms: draft.bedrooms ?? 1,
      bathrooms: draft.bathrooms ?? 1,
      minNights: draft.minNights ?? 2,
      cleaningFee: draft.cleaningFee ?? 0,
      petsAllowed: Boolean(draft.petsAllowed),
      rules: draft.rules ?? null,
      status,
      commissionRate: settings.payments.defaultCommissionRate,
    })
    .returning();

  const property = inserted[0]!;

  const keys = draft.amenities ?? [];
  if (keys.length > 0) {
    const amenityRows = await db.select().from(amenitiesTable);
    const ids = amenityRows.filter((a) => keys.includes(a.key)).map((a) => a.id);
    if (ids.length > 0) {
      await db.insert(propertyAmenities).values(ids.map((amenityId) => ({ propertyId: property.id, amenityId }))).onConflictDoNothing();
    }
  }

  let photosSaved = 0;
  const photos = draft.photos ?? [];
  for (let i = 0; i < photos.length; i += 1) {
    const file = await downloadTelegramFile(photos[i]!);
    if (!file) continue;
    await db.insert(propertyImages).values({
      propertyId: property.id,
      data: file.base64,
      contentType: file.contentType,
      alt: property.name,
      sortOrder: i,
    });
    photosSaved += 1;
  }

  await resetSession(chatId);
  await notifyAdmins({
    type: "property_created",
    title: status === "published" ? "🏡 NOWY DOMEK OPUBLIKOWANY" : "🏡 NOWY DOMEK (SZKIC)",
    body: `Nazwa: <b>${property.name}</b>\nLokalizacja: ${property.locationName}\nCena: ${formatPLN(property.pricePerNight)} / noc\nZdjęcia: ${photosSaved}\nStatus: ${status === "published" ? "OPUBLIKOWANY" : "SZKIC"}`,
    payload: { propertyId: property.id },
  });

  await reply(
    chatId,
    `✅ <b>${status === "published" ? "Domek opublikowany" : "Szkic zapisany"}</b>\n${property.name}\nZdjęcia: ${photosSaved}\n\nOferta jest widoczna pod adresem /domki/${property.slug}`,
    kb([
      [btn("🏡 Zobacz ofertę w panelu", `p:view:${property.id}`), btn("🏠 Menu", "m:menu")],
    ]),
  );
}

/* --------------------------- PANEL: DOMKI -------------------------------- */

async function showPropertiesList(chatId: string, messageId: number | undefined, page: number, intro?: string) {
  const perPage = 8;
  const rows = await db.select().from(properties).orderBy(desc(properties.createdAt)).limit(perPage).offset(page * perPage);
  const countRes = await db.execute<{ c: number }>(sql`select count(*)::int as c from properties`);
  const total = Number(countRes.rows[0]?.c ?? 0);

  if (rows.length === 0) {
    const text = `${intro ? `${intro}\n\n` : ""}Brak domków. Dodaj pierwszy:`;
    const keyboard = kb([[btn("➕ Dodaj domek", "m:add")], [btn("🏠 Menu", "m:menu")]]);
    if (messageId) await editReply(chatId, messageId, text, keyboard);
    else await reply(chatId, text, keyboard);
    return;
  }

  const lines = rows.map((p) => {
    const statusIcon = p.status === "published" ? "🟢" : p.status === "hidden" ? "🙈" : "📝";
    return `${statusIcon} <b>${esc(p.name)}</b> · ${esc(p.locationName)}\n   ${formatPLN(p.pricePerNight)}/noc · 👥 ${p.maxGuests} · ⭐ ${p.ratingAvg.toFixed(1)}`;
  });

  const keyboard = kb([
    ...rows.map((p) => [btn(`${p.status === "published" ? "🟢" : "⚪"} ${p.name}`, `p:view:${p.id}`)]),
    [
      ...(page > 0 ? [btn("⬅️ Poprzednie", `m:props:${page - 1}`)] : []),
      ...((page + 1) * perPage < total ? [btn("Następne ➡️", `m:props:${page + 1}`)] : []),
    ],
    [btn("➕ Dodaj domek", "m:add"), btn("🏠 Menu", "m:menu")],
  ]);

  const text = `${intro ? `${intro}\n\n` : ""}<b>🏡 WSZYSTKIE DOMKI</b> (${total})\n\n${lines.join("\n\n")}`;
  if (messageId) await editReply(chatId, messageId, text, keyboard);
  else await reply(chatId, text, keyboard);
}

async function showProperty(chatId: string, messageId: number | undefined, id: string, intro?: string) {
  const rows = await db.select().from(properties).where(eq(properties.id, id)).limit(1);
  const property = rows[0];
  if (!property) {
    if (messageId) await editReply(chatId, messageId, "Nie znaleziono domku.");
    return;
  }
  const stats = await db.execute<{ bookings: number; revenue: number; photos: number }>(sql`
    select
      (select count(*) from bookings where property_id = ${id} and status in ('confirmed','completed'))::int as bookings,
      (select coalesce(sum(amount),0) from payments p join bookings b on b.id = p.booking_id where b.property_id = ${id} and p.status = 'paid')::int as revenue,
      (select count(*) from property_images where property_id = ${id})::int as photos
  `);

  const text = [
    `${intro ? `✅ ${intro}\n\n` : ""}<b>${esc(property.name)}</b>`,
    `Status: ${property.status === "published" ? "🟢 OPUBLIKOWANA" : property.status === "hidden" ? "🙈 UKRYTA" : "📝 SZKIC"}${property.isFeatured ? " · ⭐ WYRÓŻNIONY" : ""}`,
    "",
    `📍 ${esc(property.locationName)}${property.voivodeship ? `, ${esc(property.voivodeship)}` : ""}`,
    `📌 Adres (prywatny): ${esc(property.addressPrivate ?? "—")}`,
    `💰 ${formatPLN(property.pricePerNight)} / noc${property.weekendPrice ? ` · weekend ${formatPLN(property.weekendPrice)}` : ""}`,
    `🧹 Sprzątanie: ${property.cleaningFee ? formatPLN(property.cleaningFee) : "brak"} · 🐾 Zwierzęta: ${property.petsAllowed ? `TAK${property.petFee ? ` (${formatPLN(property.petFee)})` : ""}` : "NIE"}`,
    `👥 ${property.maxGuests} gości · 🛏️ ${property.bedrooms} syp. · 🚿 ${property.bathrooms} łaz. · 📆 min. ${property.minNights} nocy`,
    `🕒 Zameldowanie od ${esc(property.checkInTime)} · wymeldowanie do ${esc(property.checkOutTime)}`,
    `💼 Prowizja platformy: ${property.commissionRate}% · ⭐ ocena ${property.ratingAvg.toFixed(1)} (${property.ratingCount})`,
    `📸 Zdjęcia: ${stats.rows[0]?.photos ?? 0} · 📅 Rezerwacje: ${stats.rows[0]?.bookings ?? 0} · 💳 Przychód: ${formatPLN(stats.rows[0]?.revenue ?? 0)}`,
    "",
    `<i>${esc(truncate(property.description, 240))}</i>`,
    property.rules ? `\n📋 <b>Zasady:</b> <i>${esc(truncate(property.rules, 200))}</i>` : "",
    "",
    `🔗 /domki/${property.slug}`,
  ].join("\n");

  const keyboard = kb([
    [
      property.status === "published" ? btn("🙈 Ukryj", `p:hide:${id}`) : btn("✅ Opublikuj", `p:pub:${id}`),
      btn(property.isFeatured ? "☆ Cofnij wyróżnienie" : "⭐ Wyróżnij", `p:feat:${id}`),
    ],
    [btn("📸 Zdjęcia", `p:photos:${id}`), btn("🗓️ Kalendarz", `p:cal:${id}`)],
    [btn("💰 Cena", `p:price:${id}`), btn("🗓️ Cena weekendowa", `p:wprice:${id}`)],
    [btn("💰 Cennik sezonowy", `p:pick:${id}:pricing`), btn("📆 Min. nocy", `p:minnights:${id}`)],
    [btn("✏️ Nazwa", `p:name:${id}`), btn("📍 Lokalizacja", `p:loc:${id}`)],
    [btn("📌 Adres prywatny", `p:addr:${id}`), btn("📝 Opis", `p:desc:${id}`)],
    [btn("👥 Maks. gości", `p:guests:${id}`), btn("🛏️ Sypialnie/łazienki", `p:beds:${id}`)],
    [btn("🧹 Opłata za sprzątanie", `p:cleanfee:${id}`), btn("🐾 Opłata za zwierzę", `p:petfee:${id}`)],
    [
      btn(property.petsAllowed ? "🐾 Zwierzęta: TAK" : "🚫 Zwierzęta: NIE", `p:pets:${id}`),
      btn("📋 Zasady pobytu", `p:rules:${id}`),
    ],
    [btn("🕒 Zameldowanie", `p:checkin:${id}`), btn("🕚 Wymeldowanie", `p:checkout:${id}`)],
    [btn("💼 Prowizja platformy", `p:commission:${id}`), btn("🗑️ Usuń domek", `p:del:${id}`)],
    [btn("🏠 Menu", "m:menu")],
  ]);

  if (messageId) await editReply(chatId, messageId, text, keyboard);
  else await reply(chatId, text, keyboard);
}

async function showPhotoManager(chatId: string, messageId: number | undefined, id: string, intro?: string) {
  const rows = await db.select().from(properties).where(eq(properties.id, id)).limit(1);
  const property = rows[0];
  if (!property) return;

  const photos = await db
    .select({ id: propertyImages.id, sortOrder: propertyImages.sortOrder, url: propertyImages.url })
    .from(propertyImages)
    .where(eq(propertyImages.propertyId, id))
    .orderBy(asc(propertyImages.sortOrder));

  const lines = photos.map((photo, index) => `${index === 0 ? "⭐" : "▫️"} Zdjęcie ${index + 1}`);

  const text = [
    `${intro ? `✅ ${intro}\n\n` : ""}<b>🖼️ ZDJĘCIA: ${esc(property.name)}</b>`,
    "",
    photos.length === 0
      ? "Brak zdjęć. Dodaj pierwsze zdjęcia, aby oferta wyglądała dobrze na stronie."
      : `${lines.join("\n")}\n\n⭐ = zdjęcie główne (widoczne na kartach oferty).`,
    "",
    "Możesz dodać wiele zdjęć w jednej wiadomości.",
  ].join("\n");

  const keyboard = kb([
    [btn("➕ Dodaj zdjęcia", `p:photoadd:${id}`)],
    ...photos.map((photo, index) => [
      ...(index === 0 ? [] : [btn(`⭐ Ustaw jako główne (${index + 1})`, `p:photocover:${photo.id}:${id}`)]),
      btn(`🗑️ Usuń zdjęcie ${index + 1}`, `p:photodel:${photo.id}:${id}`),
    ]),
    [btn("🔙 Wróć do oferty", `p:view:${id}`), btn("🏠 Menu", "m:menu")],
  ]);

  if (messageId) await editReply(chatId, messageId, text, keyboard);
  else await reply(chatId, text, keyboard);
}

async function showCalendar(chatId: string, messageId: number | undefined, id: string) {
  const from = todayISO();
  const to = addDays(from, 90);
  const blocks = await db
    .select()
    .from(availability)
    .where(and(eq(availability.propertyId, id), gte(availability.date, from)))
    .limit(40);
  const bookingRows = await db
    .select({ code: bookings.code, checkIn: bookings.checkIn, checkOut: bookings.checkOut, status: bookings.status, guestName: bookings.guestName })
    .from(bookings)
    .where(and(eq(bookings.propertyId, id), inArray(bookings.status, ["pending", "confirmed"]), sql`${bookings.checkOut} > ${from}::date`))
    .orderBy(bookings.checkIn)
    .limit(20);

  const lines: string[] = [];
  for (const b of bookingRows) {
    lines.push(`📅 ${formatDatePL(b.checkIn)} – ${formatDatePL(b.checkOut)} · ${esc(b.guestName)} · <code>${b.code}</code>${b.status === "pending" ? " ⏳" : ""}`);
  }
  for (const b of blocks.filter((x) => x.status === "blocked")) {
    lines.push(`🚫 ${formatDatePL(b.date)} – blokada`);
  }

  const text = [
    `<b>🗓️ KALENDARZ</b> (do ${formatDatePL(to)})`,
    "",
    lines.length ? lines.join("\n") : "Brak zajętych terminów w najbliższych 90 dniach.",
  ].join("\n");

  const keyboard = kb([
    [btn("🚫 Zablokuj termin", `p:block:${id}`)],
    [btn("🔙 Wróć do oferty", `p:view:${id}`)],
  ]);
  if (messageId) await editReply(chatId, messageId, text, keyboard);
  else await reply(chatId, text, keyboard);
}

async function showPricingPicker(chatId: string, messageId: number | undefined, action: string) {
  const rows = await db
    .select({ id: properties.id, name: properties.name, price: properties.pricePerNight })
    .from(properties)
    .orderBy(desc(properties.bookingsCount))
    .limit(20);
  const text = "<b>💰 CENNIKI</b>\n\nWybierz domek, aby zarządzać ceną, weekendami i cenami sezonowymi:";
  const keyboard = kb([
    ...rows.map((p) => [btn(`${p.name} · ${formatPLN(p.price)}`, `p:pick:${p.id}:${action}`)]),
    [btn("🏠 Menu", "m:menu")],
  ]);
  if (messageId) await editReply(chatId, messageId, text, keyboard);
  else await reply(chatId, text, keyboard);
}

async function showPropertyPricing(chatId: string, messageId: number | undefined, id: string, intro?: string) {
  const rows = await db.select().from(properties).where(eq(properties.id, id)).limit(1);
  const property = rows[0];
  if (!property) return;
  const rules = await db.select().from(pricingRules).where(eq(pricingRules.propertyId, id)).orderBy(desc(pricingRules.priority));

  const ruleLines = rules.map((r) => {
    const scope = r.dateFrom || r.dateTo ? `${r.dateFrom ?? "…"} → ${r.dateTo ?? "…"}` : "cały rok";
    const value = r.discountPercent ? `rabat ${r.discountPercent}%` : r.pricePerNight ? formatPLN(r.pricePerNight) : r.multiplier ? `×${r.multiplier}` : r.minNights ? `min. ${r.minNights} nocy` : "–";
    return `• <b>${esc(r.name)}</b> (${r.type}) ${scope} · ${value}${r.isActive ? "" : " · 🚫 nieaktywna"}`;
  });

  const text = [
    `${intro ? `✅ ${intro}\n\n` : ""}<b>💰 CENNIK: ${esc(property.name)}</b>`,
    "",
    `Cena podstawowa: <b>${formatPLN(property.pricePerNight)}</b> / noc`,
    `Cena weekendowa (pt/sob): <b>${property.weekendPrice ? formatPLN(property.weekendPrice) : "jak podstawowa"}</b>`,
    `Minimalny pobyt: <b>${property.minNights}</b> nocy`,
    "",
    rules.length ? `<b>Reguły sezonowe:</b>\n${ruleLines.join("\n")}` : "Brak reguł sezonowych.",
  ].join("\n");

  const keyboard = kb([
    [btn("💰 Zmień cenę", `p:price:${id}`), btn("🗓️ Cena weekendowa", `p:wprice:${id}`)],
    [btn("➕ Dodaj regułę sezonową", `p:rule:${id}`), btn("📆 Min. nocy", `p:minnights:${id}`)],
    ...rules.map((r) => [btn(`🗑️ Usuń: ${r.name}`, `p:ruledel:${r.id}:${id}`)]),
    [btn("🔙 Wróć do oferty", `p:view:${id}`), btn("🏠 Menu", "m:menu")],
  ]);

  if (messageId) await editReply(chatId, messageId, text, keyboard);
  else await reply(chatId, text, keyboard);
}

/* ------------------------- PANEL: REZERWACJE ----------------------------- */

async function showBookingsMenu(chatId: string, messageId: number | undefined) {
  const text = "<b>📅 REZERWACJE</b>\n\nWybierz widok:";
  const keyboard = kb([
    [btn("🔜 Nadchodzące", "b:list:upcoming:0"), btn("📚 Wszystkie", "b:list:all:0")],
    [btn("🕘 Historia", "b:list:history:0"), btn("🔎 Szukaj", "b:search")],
    [btn("🏠 Menu", "m:menu")],
  ]);
  if (messageId) await editReply(chatId, messageId, text, keyboard);
  else await reply(chatId, text, keyboard);
}

async function showBookingsList(chatId: string, messageId: number | undefined, filter: string, page: number) {
  const perPage = 8;
  const today = todayISO();
  const conditions = [];
  if (filter === "upcoming") {
    conditions.push(inArray(bookings.status, ["pending", "confirmed"]));
    conditions.push(sql`${bookings.checkIn} >= ${today}::date`);
  } else if (filter === "history") {
    conditions.push(sql`(${bookings.status} in ('cancelled','expired','completed') or ${bookings.checkOut} < ${today}::date)`);
  }
  const where = conditions.length ? and(...conditions) : undefined;

  const rows = await db
    .select({
      code: bookings.code,
      guestName: bookings.guestName,
      checkIn: bookings.checkIn,
      checkOut: bookings.checkOut,
      status: bookings.status,
      paymentStatus: bookings.paymentStatus,
      totalAmount: bookings.totalAmount,
      paidAmount: bookings.paidAmount,
      propertyName: properties.name,
    })
    .from(bookings)
    .innerJoin(properties, eq(properties.id, bookings.propertyId))
    .where(where)
    .orderBy(desc(bookings.checkIn))
    .limit(perPage)
    .offset(page * perPage);

  const statusIcon = (s: string) => (s === "confirmed" ? "🟢" : s === "pending" ? "🟡" : s === "cancelled" ? "🔴" : s === "expired" ? "⚫" : "⚪");

  if (rows.length === 0) {
    const keyboard = kb([[btn("🔙 Rezerwacje", "m:bookings")], [btn("🏠 Menu", "m:menu")]]);
    if (messageId) await editReply(chatId, messageId, "Brak rezerwacji w tym widoku.", keyboard);
    return;
  }

  const lines = rows.map(
    (b) =>
      `${statusIcon(b.status)} <b>${b.code}</b> · ${esc(b.guestName)}\n   ${esc(b.propertyName)} · ${formatDatePL(b.checkIn)}–${formatDatePL(b.checkOut)}\n   ${formatPLN(b.totalAmount)} · ${b.paymentStatus === "paid" ? "opłacona" : "nieopłacona"}`,
  );

  const keyboard = kb([
    ...rows.map((b) => [btn(`${statusIcon(b.status)} ${b.code} · ${b.guestName}`, `b:view:${b.code}`)]),
    [
      ...(page > 0 ? [btn("⬅️", `b:list:${filter}:${page - 1}`)] : []),
      ...(rows.length === perPage ? [btn("➡️", `b:list:${filter}:${page + 1}`)] : []),
    ],
    [btn("🔙 Rezerwacje", "m:bookings"), btn("🏠 Menu", "m:menu")],
  ]);

  if (messageId) await editReply(chatId, messageId, `<b>📅 REZERWACJE</b>\n\n${lines.join("\n\n")}`, keyboard);
  else await reply(chatId, `<b>📅 REZERWACJE</b>\n\n${lines.join("\n\n")}`, keyboard);
}

async function showBooking(chatId: string, messageId: number | undefined, code: string, intro?: string) {
  const rows = await db
    .select({ b: bookings, p: properties })
    .from(bookings)
    .innerJoin(properties, eq(properties.id, bookings.propertyId))
    .where(eq(bookings.code, code))
    .limit(1);
  const row = rows[0];
  if (!row) {
    if (messageId) await editReply(chatId, messageId, "Nie znaleziono rezerwacji.");
    return;
  }
  const { b, p } = row;
  const paymentRows = await db.select().from(payments).where(eq(payments.bookingId, b.id)).orderBy(desc(payments.createdAt)).limit(5);

  const text = [
    `${intro ? `✅ ${intro}\n\n` : ""}<b>📅 REZERWACJA #${b.code}</b>`,
    `Status: ${b.status === "confirmed" ? "🟢 POTWIERDZONA" : b.status === "pending" ? "🟡 OCZEKUJE NA PŁATNOŚĆ" : b.status === "cancelled" ? "🔴 ANULOWANA" : b.status === "expired" ? "⚫ WYGASŁA" : "⚪ ZAKOŃCZONA"}`,
    "",
    `🏡 <b>${esc(p.name)}</b>`,
    `📍 ${esc(p.locationName)}`,
    `📌 Adres (prywatnie): ${esc(p.addressPrivate ?? "—")}`,
    "",
    `👤 ${esc(b.guestName)}`,
    `📞 ${esc(b.guestPhone)}`,
    `✉️ ${esc(b.guestEmail)}`,
    b.guestNote ? `📝 ${esc(b.guestNote)}` : "",
    "",
    `🗓️ ${formatDatePL(b.checkIn, true)} → ${formatDatePL(b.checkOut, true)} (${b.nights} nocy)`,
    `👥 ${b.guests} gości`,
    `💰 Wartość: <b>${formatPLN(b.totalAmount)}</b>`,
    `💳 Opłacono: <b>${formatPLN(b.paidAmount)}</b> · ${b.paymentStatus}`,
    b.paymentStatus !== "paid" ? `➡️ Pozostało do zapłaty: <b>${formatPLN(Math.max(0, b.totalAmount - b.paidAmount))}</b>` : "",
    b.holdExpiresAt ? `⏳ Blokada wygasa: ${new Date(b.holdExpiresAt).toLocaleString("pl-PL")}` : "",
    `🔗 Podgląd dla klienta: /rezerwacja/${b.code}`,
    paymentRows.length ? `\n<b>Płatności:</b>\n${paymentRows.map((pay) => `• ${pay.orderRef} · ${formatPLN(pay.amount)} · ${pay.status}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const keyboard = kb([
    ...(b.status !== "cancelled" ? [[btn("❌ Anuluj rezerwację", `b:cancel:${b.code}`)]] : []),
    ...(b.paymentStatus !== "paid" ? [[btn("✅ Oznacz jako opłaconą", `b:paid:${b.code}`)]] : []),
    [btn("🔙 Rezerwacje", "m:bookings"), btn("🏠 Menu", "m:menu")],
  ]);

  if (messageId) await editReply(chatId, messageId, text, keyboard);
  else await reply(chatId, text, keyboard);
}

async function markBookingPaidManually(code: string) {
  const rows = await db.select().from(bookings).where(eq(bookings.code, code)).limit(1);
  const booking = rows[0];
  if (!booking) return;
  const outstanding = Math.max(0, booking.totalAmount - booking.paidAmount);
  if (outstanding === 0) return;
  await db.insert(payments).values({
    bookingId: booking.id,
    provider: "manual",
    orderRef: `${code}-MANUAL-${Date.now().toString(36)}`,
    kind: "full",
    methodKey: booking.paymentMethodKey ?? "blik",
    amount: outstanding,
    status: "paid",
    paidAt: new Date(),
    description: "Płatność potwierdzona ręcznie przez administratora",
  });
  await db
    .update(bookings)
    .set({
      paidAmount: booking.totalAmount,
      paymentStatus: "paid",
      status: booking.status === "pending" ? "confirmed" : booking.status,
      holdExpiresAt: null,
      updatedAt: new Date(),
    })
    .where(eq(bookings.id, booking.id));
}

/* ------------------------- PANEL: PŁATNOŚCI ------------------------------ */

async function showPaymentsMenu(chatId: string, messageId: number | undefined, intro?: string) {
  const agg = await db.execute<{ pending: number; paid: number; failed: number; refunded: number; pending_amount: number }>(sql`
    select
      (select count(*) from payments where status = 'pending')::int as pending,
      (select count(*) from payments where status = 'paid')::int as paid,
      (select count(*) from payments where status = 'failed')::int as failed,
      (select count(*) from payments where status = 'refunded')::int as refunded,
      (select coalesce(sum(amount),0) from payments where status = 'pending')::int as pending_amount
  `);
  const a = agg.rows[0];

  const text = [
    `${intro ? `✅ ${intro}\n\n` : ""}<b>💳 PŁATNOŚCI</b>`,
    "",
    `🟡 Oczekujące: ${a?.pending ?? 0} (${formatPLN(a?.pending_amount ?? 0)})`,
    `🟢 Opłacone: ${a?.paid ?? 0}`,
    `🔴 Nieudane: ${a?.failed ?? 0}`,
    `↩️ Zwroty: ${a?.refunded ?? 0}`,
  ].join("\n");

  const keyboard = kb([
    [btn("🟡 Oczekujące", "pay:list:pending:0"), btn("🟢 Opłacone", "pay:list:paid:0")],
    [btn("🔴 Nieudane", "pay:list:failed:0"), btn("↩️ Zwroty", "pay:list:refunded:0")],
    [btn("⚙️ Metody płatności", "pay:methods")],
    [btn("🏠 Menu", "m:menu")],
  ]);
  if (messageId) await editReply(chatId, messageId, text, keyboard);
  else await reply(chatId, text, keyboard);
}

async function showPaymentsList(chatId: string, messageId: number | undefined, status: string, page: number) {
  const rows = await listPayments({ status: [status], limit: 8 });
  if (rows.length === 0) {
    const keyboard = kb([[btn("🔙 Płatności", "m:payments")], [btn("🏠 Menu", "m:menu")]]);
    if (messageId) await editReply(chatId, messageId, "Brak płatności w tej kategorii.", keyboard);
    return;
  }
  const lines = rows.map(
    (r) => `${r.payment.status === "paid" ? "🟢" : r.payment.status === "pending" ? "🟡" : "🔴"} <b>${formatPLN(r.payment.amount)}</b> · ${r.payment.methodKey ?? "–"}\n   #${r.bookingCode} · ${esc(r.guestName)} · ${esc(r.propertyName)}`,
  );
  const keyboard = kb([
    ...rows.map((r) => [btn(`${formatPLN(r.payment.amount)} · ${r.bookingCode}`, `pay:view:${r.payment.orderRef}`)]),
    [btn("🔙 Płatności", "m:payments"), btn("🏠 Menu", "m:menu")],
  ]);
  void page;
  if (messageId) await editReply(chatId, messageId, `<b>💳 PŁATNOŚCI (${status})</b>\n\n${lines.join("\n\n")}`, keyboard);
  else await reply(chatId, `<b>💳 PŁATNOŚCI (${status})</b>\n\n${lines.join("\n\n")}`, keyboard);
}

async function showPayment(chatId: string, messageId: number | undefined, orderRef: string, intro?: string) {
  const rows = await db
    .select({ pay: payments, b: bookings, p: properties })
    .from(payments)
    .innerJoin(bookings, eq(bookings.id, payments.bookingId))
    .innerJoin(properties, eq(properties.id, bookings.propertyId))
    .where(eq(payments.orderRef, orderRef))
    .limit(1);
  const row = rows[0];
  if (!row) {
    if (messageId) await editReply(chatId, messageId, "Nie znaleziono płatności.");
    return;
  }
  const { pay, b, p } = row;
  const text = [
    `${intro ? `✅ ${intro}\n\n` : ""}<b>💳 PŁATNOŚĆ</b>`,
    `Status: ${pay.status === "paid" ? "🟢 OPŁACONA" : pay.status === "pending" ? "🟡 OCZEKUJE" : pay.status === "refunded" ? "↩️ ZWrócona" : "🔴 NIEUDANA"}`,
    "",
    `Zamówienie: <code>${esc(pay.orderRef)}</code>`,
    `Kwota: <b>${formatPLN(pay.amount)}</b> (płatność za pobyt)`,
    `Metoda: ${esc(pay.methodKey ?? "–")}`,
    `Operator: ${esc(pay.provider)}`,
    `Prowizja operatora: ${formatPLN(pay.feeAmount)}`,
    pay.paidAt ? `Opłacono: ${new Date(pay.paidAt).toLocaleString("pl-PL")}` : "",
    "",
    `Rezerwacja: #${b.code} · ${esc(b.guestName)}`,
    `Domek: ${esc(p.name)}`,
    `Termin: ${formatDatePL(b.checkIn)} – ${formatDatePL(b.checkOut)}`,
  ]
    .filter(Boolean)
    .join("\n");

  const keyboard = kb([
    ...(pay.status === "pending"
      ? [
          [btn("✅ Płatność otrzymana", `pay:mark:${pay.orderRef}`)],
          [btn("❌ Płatność nieudana", `pay:fail:${pay.orderRef}`)],
        ]
      : []),
    ...(pay.status === "paid" ? [[btn("↩️ Zwróć płatność", `pay:refund:${pay.orderRef}`)]] : []),
    [btn("🔙 Płatności", "m:payments"), btn("🏠 Menu", "m:menu")],
  ]);
  if (messageId) await editReply(chatId, messageId, text, keyboard);
  else await reply(chatId, text, keyboard);
}

async function markPaymentPaidManually(orderRef: string) {
  const { markPaymentPaid } = await import("@/lib/payments");
  await markPaymentPaid({ orderRef, rawPayload: { manual: true } });
}

async function showPaymentMethods(chatId: string, messageId: number | undefined, intro?: string) {
  const rows = await db.select().from(paymentMethods).orderBy(paymentMethods.sortOrder);

  const lines = rows.map(
    (m) => `${m.isEnabled ? "🟢 WŁĄCZONA" : "🔴 WYŁĄCZONA"} – ${m.icon ?? ""} <b>${esc(m.label)}</b>\n   <i>${esc(m.description ?? "")}</i>`,
  );
  const text = [
    `${intro ? `✅ ${intro}\n\n` : ""}<b>⚙️ METODY PŁATNOŚCI</b>`,
    "",
    ...lines,
    "",
    `Model płatności: <b>pełna kwota online przy rezerwacji</b>`,
    paymentsAvailable()
      ? `Bramka Przelewy24: <b>🟢 podłączona</b>`
      : `Bramka Przelewy24: <b>🔴 brak konfiguracji</b>\n<i>Uzupełnij P24_MERCHANT_ID, P24_API_KEY, P24_CRC w zmiennych środowiskowych.</i>`,
    "",
    "Kliknij metodę, aby przełączyć WŁĄCZ / WYŁĄCZ. Zmiana działa natychmiast na stronie.",
    "Wyłączona metoda znika z formularza rezerwacji.",
  ].join("\n");

  const keyboard = kb([
    ...rows.map((m) => [btn(`${m.isEnabled ? "🟢" : "🔴"} ${m.label}`, `pm:t:${m.key}`)]),
    [btn("🔙 Płatności", "m:payments"), btn("🏠 Menu", "m:menu")],
  ]);
  if (messageId) await editReply(chatId, messageId, text, keyboard);
  else await reply(chatId, text, keyboard);
}

/* ------------------------- PANEL: STATYSTYKI ---------------------------- */

async function showStats(chatId: string, messageId: number | undefined) {
  const res = await db.execute<{
    props_total: number;
    props_pub: number;
    bookings_total: number;
    bookings_new: number;
    rev_today: number;
    rev_month: number;
    rev_year: number;
    rev_total: number;
    fees_total: number;
    outstanding: number;
    bookings_value: number;
    avg_booking: number;
  }>(sql`
    select
      (select count(*) from properties)::int as props_total,
      (select count(*) from properties where status = 'published')::int as props_pub,
      (select count(*) from bookings)::int as bookings_total,
      (select count(*) from bookings where created_at > now() - interval '7 days')::int as bookings_new,
      (select coalesce(sum(amount),0) from payments where status = 'paid' and paid_at::date = current_date)::int as rev_today,
      (select coalesce(sum(amount),0) from payments where status = 'paid' and date_trunc('month', paid_at) = date_trunc('month', current_date))::int as rev_month,
      (select coalesce(sum(amount),0) from payments where status = 'paid' and date_trunc('year', paid_at) = date_trunc('year', current_date))::int as rev_year,
      (select coalesce(sum(amount),0) from payments where status = 'paid')::int as rev_total,
      (select coalesce(sum(fee_amount),0) from payments where status = 'paid')::int as fees_total,
      (select coalesce(sum(total_amount - paid_amount),0) from bookings where status in ('pending','confirmed') and payment_status <> 'paid')::int as outstanding,
      (select coalesce(sum(total_amount),0) from bookings where status in ('confirmed','completed'))::int as bookings_value,
      (select coalesce(round(avg(total_amount)),0) from bookings where status in ('confirmed','completed'))::int as avg_booking
  `);
  const s = res.rows[0];

  const topProps = await db
    .select({ name: properties.name, bookingsCount: properties.bookingsCount, ratingAvg: properties.ratingAvg })
    .from(properties)
    .orderBy(desc(properties.bookingsCount))
    .limit(3);

  const topTerms = await db.execute<{ month: string; c: number }>(sql`
    select to_char(check_in, 'YYYY-MM') as month, count(*)::int as c
    from bookings
    where status in ('pending','confirmed','completed')
    group by 1
    order by 2 desc
    limit 3
  `);

  const text = [
    "<b>📊 STATYSTYKI</b>",
    "",
    `🏡 Domki: <b>${s?.props_total ?? 0}</b> (aktywne: ${s?.props_pub ?? 0})`,
    `📅 Rezerwacje: <b>${s?.bookings_total ?? 0}</b> (nowe 7 dni: ${s?.bookings_new ?? 0})`,
    "",
    "<b>💳 Realnie otrzymane płatności</b>",
    `• dzisiaj: <b>${formatPLN(s?.rev_today ?? 0)}</b>`,
    `• ten miesiąc: <b>${formatPLN(s?.rev_month ?? 0)}</b>`,
    `• ten rok: <b>${formatPLN(s?.rev_year ?? 0)}</b>`,
    `• łącznie: ${formatPLN(s?.rev_total ?? 0)}`,
    `• prowizje operatorów: ${formatPLN(s?.fees_total ?? 0)}`,
    "",
    "<b>📈 Wartość rezerwacji (nie mylić z przychodem)</b>",
    `• potwierdzone: ${formatPLN(s?.bookings_value ?? 0)}`,
    `• średnia wartość: ${formatPLN(s?.avg_booking ?? 0)}`,
    `• oczekujące płatności: <b>${formatPLN(s?.outstanding ?? 0)}</b>`,
    "",
    `<b>🏆 Najpopularniejsze domki</b>\n${topProps.map((p) => `• ${esc(p.name)} – ${p.bookingsCount} rez.`).join("\n") || "–"}`,
    "",
    `<b>🗓️ Najczęściej wybierane terminy</b>\n${topTerms.rows.map((t) => `• ${t.month}: ${t.c}`).join("\n") || "–"}`,
    "",
    "<i>Przychód = wyłącznie zrealizowane płatności (status: paid). Nieopłacone rezerwacje nie są liczone jako przychód.</i>",
  ].join("\n");

  const keyboard = kb([
    [btn("🔄 Odśwież", "m:stats"), btn("🏠 Menu", "m:menu")],
  ]);
  if (messageId) await editReply(chatId, messageId, text, keyboard);
  else await reply(chatId, text, keyboard);
}

/* ------------------------- PANEL: OPINIE -------------------------------- */

async function showReviews(chatId: string, messageId: number | undefined, intro?: string) {
  const rows = await db
    .select({ r: reviews, p: properties })
    .from(reviews)
    .innerJoin(properties, eq(properties.id, reviews.propertyId))
    .orderBy(desc(reviews.createdAt))
    .limit(8);

  if (rows.length === 0) {
    const keyboard = kb([[btn("🏠 Menu", "m:menu")]]);
    if (messageId) await editReply(chatId, messageId, "Brak opinii.", keyboard);
    return;
  }

  const lines = rows.map(
    (row) =>
      `${row.r.status === "published" ? "🟢" : row.r.status === "pending" ? "🟡" : "🔴"} <b>${esc(row.p.name)}</b> · ${"⭐".repeat(Math.max(1, Math.min(5, row.r.rating)))}\n   ${esc(row.r.authorName)}: ${esc(truncate(row.r.content, 160))}`,
  );
  const keyboard = kb([
    ...rows
      .filter((row) => row.r.status === "pending")
      .map((row) => [btn(`✅ Publikuj: ${row.r.authorName}`, `r:ok:${row.r.id}`), btn("🗑️ Odrzuć", `r:no:${row.r.id}`)]),
    [btn("🏠 Menu", "m:menu")],
  ]);
  const text = `${intro ? `✅ ${intro}\n\n` : ""}<b>⭐ OPINIE</b>\n\n${lines.join("\n\n")}`;
  if (messageId) await editReply(chatId, messageId, text, keyboard);
  else await reply(chatId, text, keyboard);
}

/* ------------------------- PANEL: USTAWIENIA ---------------------------- */

async function showSettings(chatId: string, messageId: number | undefined, intro?: string) {
  const settings = await getSettings();
  const text = [
    `${intro ? `✅ ${intro}\n\n` : ""}<b>⚙️ USTAWIENIA</b>`,
    "",
    `<b>Płatności</b>`,
    `• Model: <b>pełna płatność online przy rezerwacji</b>`,
    `• Blokada terminu: <b>${settings.payments.holdMinutes} min</b>`,
    `• Minimalna kwota rezerwacji: <b>${formatPLN(settings.payments.minBookingAmount)}</b>`,
    `• Przypomnienia o nieopłaconych: <b>${settings.payments.remindersEnabled ? "TAK" : "NIE"}</b>`,
    "",
    `<b>Prowizja platformy</b>: ${settings.payments.defaultCommissionRate}%`,
    "",
    `<b>Zasady zwrotów</b>\n<i>${esc(settings.payments.refundPolicy)}</i>`,
  ].join("\n");

  const keyboard = kb([
    [btn(`Przypomnienia: ${settings.payments.remindersEnabled ? "TAK" : "NIE"}`, "s:t:remindersEnabled")],
    [btn("⏳ Blokada (min)", "s:set:holdMinutes"), btn("💵 Min. kwota (zł)", "s:set:minAmount")],
    [btn("💳 Metody płatności", "pay:methods")],
    [btn("🏠 Menu", "m:menu")],
  ]);
  if (messageId) await editReply(chatId, messageId, text, keyboard);
  else await reply(chatId, text, keyboard);
}

async function showNotifications(chatId: string, messageId: number | undefined) {
  const rows = await db.select().from(notificationsTable).orderBy(desc(notificationsTable.createdAt)).limit(10);
  const settings = await getSettings();
  const lines = rows.map(
    (n) => `${n.status === "sent" ? "✅" : n.status === "failed" ? "⚠️" : "⏳"} <b>${esc(n.title)}</b>\n   ${new Date(n.createdAt).toLocaleString("pl-PL")}\n   ${esc(truncate(n.body.replace(/\n/g, " · "), 180))}`,
  );
  const text = [
    "<b>🔔 POWIADOMIENIA</b>",
    "",
    `Przypomnienia o dopłatach: <b>${settings.payments.remindersEnabled ? "WŁĄCZONE" : "WYŁĄCZONE"}</b>`,
    "",
    lines.length ? lines.join("\n\n") : "Brak powiadomień.",
  ].join("\n");
  const keyboard = kb([
    [btn(`Przypomnienia: ${settings.payments.remindersEnabled ? "TAK" : "NIE"}`, "s:t:remindersEnabled")],
    [btn("🏠 Menu", "m:menu")],
  ]);
  if (messageId) await editReply(chatId, messageId, text, keyboard);
  else await reply(chatId, text, keyboard);
}

export type { PaymentMethodRow };
