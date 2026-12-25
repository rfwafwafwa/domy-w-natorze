import { relations } from "drizzle-orm";
import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/* -------------------------------------------------------------------------- */
/*  UŻYTKOWNICY / WŁAŚCICIELE                                                 */
/* -------------------------------------------------------------------------- */

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: varchar("email", { length: 255 }).notNull(),
    passwordHash: text("password_hash"),
    fullName: varchar("full_name", { length: 180 }),
    phone: varchar("phone", { length: 40 }),
    // 'admin' | 'owner' | 'customer'
    role: varchar("role", { length: 20 }).notNull().default("customer"),
    telegramUserId: varchar("telegram_user_id", { length: 40 }),
    locale: varchar("locale", { length: 8 }).notNull().default("pl"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_email_unique").on(t.email)],
);

export const owners = pgTable(
  "owners",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    displayName: varchar("display_name", { length: 180 }).notNull(),
    email: varchar("email", { length: 255 }),
    phone: varchar("phone", { length: 40 }),
    // 'pending' | 'approved' | 'rejected'
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    /** prowizja platformy w % (np. 10, 12, 15) */
    commissionRate: integer("commission_rate").notNull().default(12),
    payoutIban: varchar("payout_iban", { length: 64 }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("owners_user_idx").on(t.userId)],
);

/* -------------------------------------------------------------------------- */
/*  UDOGODNIENIA                                                              */
/* -------------------------------------------------------------------------- */

export const amenities = pgTable(
  "amenities",
  {
    id: serial("id").primaryKey(),
    key: varchar("key", { length: 60 }).notNull(),
    label: varchar("label", { length: 120 }).notNull(),
    icon: varchar("icon", { length: 16 }),
    // 'wellness' | 'view' | 'comfort' | 'outdoor' | 'family'
    category: varchar("category", { length: 30 }).notNull().default("comfort"),
    isFilterable: boolean("is_filterable").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [uniqueIndex("amenities_key_unique").on(t.key)],
);

/* -------------------------------------------------------------------------- */
/*  DOMKI                                                                     */
/* -------------------------------------------------------------------------- */

export const properties = pgTable(
  "properties",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id").references(() => owners.id, { onDelete: "set null" }),
    slug: varchar("slug", { length: 160 }).notNull(),
    name: varchar("name", { length: 180 }).notNull(),
    shortDescription: text("short_description"),
    description: text("description").notNull().default(""),
    locationName: varchar("location_name", { length: 160 }).notNull(),
    region: varchar("region", { length: 120 }),
    voivodeship: varchar("voivodeship", { length: 80 }),
    /** pełny adres – dane prywatne, nigdy nie publikowane na stronie */
    addressPrivate: text("address_private"),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    /** cena bazowa za noc w groszach */
    pricePerNight: integer("price_per_night").notNull(),
    /** cena weekendowa (pt/sob) w groszach – nadpisuje bazową */
    weekendPrice: integer("weekend_price"),
    maxGuests: integer("max_guests").notNull().default(4),
    bedrooms: integer("bedrooms").notNull().default(1),
    bathrooms: integer("bathrooms").notNull().default(1),
    minNights: integer("min_nights").notNull().default(1),
    checkInTime: varchar("check_in_time", { length: 8 }).notNull().default("15:00"),
    checkOutTime: varchar("check_out_time", { length: 8 }).notNull().default("11:00"),
    petsAllowed: boolean("pets_allowed").notNull().default(false),
    petFee: integer("pet_fee").notNull().default(0),
    cleaningFee: integer("cleaning_fee").notNull().default(0),
    rules: text("rules"),
    /** 'draft' | 'published' | 'hidden' */
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    isFeatured: boolean("is_featured").notNull().default(false),
    isRomantic: boolean("is_romantic").notNull().default(false),
    ratingAvg: doublePrecision("rating_avg").notNull().default(0),
    ratingCount: integer("rating_count").notNull().default(0),
    views: integer("views").notNull().default(0),
    bookingsCount: integer("bookings_count").notNull().default(0),
    commissionRate: integer("commission_rate").notNull().default(12),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("properties_slug_unique").on(t.slug),
    index("properties_status_idx").on(t.status),
    index("properties_voivodeship_idx").on(t.voivodeship),
  ],
);

export const propertyImages = pgTable(
  "property_images",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    /** zdalny adres zdjęcia (CDN / zewnętrzny hosting) */
    url: text("url"),
    /** zdjęcie wgrane przez Telegram – binaria jako base64 (serwowane przez /api/images/[id]) */
    data: text("data"),
    contentType: varchar("content_type", { length: 60 }),
    alt: varchar("alt", { length: 240 }),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("property_images_property_idx").on(t.propertyId)],
);

export const propertyAmenities = pgTable(
  "property_amenities",
  {
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    amenityId: integer("amenity_id")
      .notNull()
      .references(() => amenities.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.propertyId, t.amenityId] })],
);

/* -------------------------------------------------------------------------- */
/*  KALENDARZ / CENY                                                          */
/* -------------------------------------------------------------------------- */

export const availability = pgTable(
  "availability",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    /** 'blocked' | 'open' */
    status: varchar("status", { length: 20 }).notNull().default("blocked"),
    /** nadpisanie ceny za tę noc (grosze) */
    priceOverride: integer("price_override"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("availability_property_date_unique").on(t.propertyId, t.date)],
);

export const pricingRules = pgTable(
  "pricing_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: uuid("property_id").references(() => properties.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 140 }).notNull(),
    /** 'seasonal' | 'weekend' | 'holiday' | 'discount' | 'min_nights' */
    type: varchar("type", { length: 30 }).notNull(),
    dateFrom: date("date_from"),
    dateTo: date("date_to"),
    /** 1 = poniedziałek ... 7 = niedziela (tylko dla weekend) */
    weekdayFrom: integer("weekday_from"),
    weekdayTo: integer("weekday_to"),
    /** nowa cena za noc (grosze) */
    pricePerNight: integer("price_per_night"),
    /** mnożnik ceny bazowej, np. 1.15 */
    multiplier: doublePrecision("multiplier"),
    /** rabat procentowy dla type = 'discount' */
    discountPercent: integer("discount_percent"),
    minNights: integer("min_nights"),
    priority: integer("priority").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("pricing_rules_property_idx").on(t.propertyId)],
);

/* -------------------------------------------------------------------------- */
/*  REZERWACJE                                                                */
/* -------------------------------------------------------------------------- */

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: varchar("code", { length: 24 }).notNull(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "restrict" }),
    guestName: varchar("guest_name", { length: 180 }).notNull(),
    guestEmail: varchar("guest_email", { length: 255 }).notNull(),
    guestPhone: varchar("guest_phone", { length: 40 }).notNull(),
    guestNote: text("guest_note"),
    checkIn: date("check_in").notNull(),
    checkOut: date("check_out").notNull(),
    nights: integer("nights").notNull(),
    guests: integer("guests").notNull().default(2),
    /** wartość rezerwacji w groszach */
    totalAmount: integer("total_amount").notNull(),
    depositAmount: integer("deposit_amount").notNull().default(0),
    paidAmount: integer("paid_amount").notNull().default(0),
    commissionRate: integer("commission_rate").notNull().default(12),
    currency: varchar("currency", { length: 3 }).notNull().default("PLN"),
    /** 'pending' (blokada czasowa) | 'confirmed' | 'cancelled' | 'expired' | 'completed' */
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    /** 'unpaid' | 'deposit_paid' | 'paid' | 'refunded' | 'partially_refunded' */
    paymentStatus: varchar("payment_status", { length: 24 }).notNull().default("unpaid"),
    paymentMethodKey: varchar("payment_method_key", { length: 40 }),
    /** moment wygaśnięcia blokady terminu dla nieopłaconej rezerwacji */
    holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
    /** termin dopłaty pozostałej kwoty */
    balanceDueAt: date("balance_due_at"),
    source: varchar("source", { length: 20 }).notNull().default("web"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: text("cancel_reason"),
    remindersSent: integer("reminders_sent").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("bookings_code_unique").on(t.code),
    index("bookings_property_idx").on(t.propertyId),
    index("bookings_status_idx").on(t.status),
  ],
);

/* -------------------------------------------------------------------------- */
/*  PŁATNOŚCI                                                                 */
/* -------------------------------------------------------------------------- */

export const paymentMethods = pgTable(
  "payment_methods",
  {
    id: serial("id").primaryKey(),
    /** 'blik' | 'fast_transfer' | 'card' */
    key: varchar("key", { length: 40 }).notNull(),
    label: varchar("label", { length: 120 }).notNull(),
    description: varchar("description", { length: 240 }),
    icon: varchar("icon", { length: 16 }),
    /** kod metody w Przelewy24 (methodId) */
    providerMethodId: integer("provider_method_id"),
    isEnabled: boolean("is_enabled").notNull().default(true),
    isOnline: boolean("is_online").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("payment_methods_key_unique").on(t.key)],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    /** 'przelewy24' | 'tpay' */
    provider: varchar("provider", { length: 30 }).notNull().default("przelewy24"),
    /** nasz identyfikator zamówienia przekazywany operatorowi */
    orderRef: varchar("order_ref", { length: 80 }).notNull(),
    sessionId: varchar("session_id", { length: 120 }),
    providerTransactionId: varchar("provider_transaction_id", { length: 120 }),
    /** 'deposit' | 'full' | 'balance' */
    kind: varchar("kind", { length: 20 }).notNull().default("full"),
    methodKey: varchar("method_key", { length: 40 }),
    amount: integer("amount").notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("PLN"),
    /** prowizja operatora (grosze) – jeśli raportowana */
    feeAmount: integer("fee_amount").notNull().default(0),
    /** 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded' */
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    /** klucz idempotencji webhooka – zabezpiecza przed podwójnym księgowaniem */
    webhookEventId: varchar("webhook_event_id", { length: 160 }),
    description: text("description"),
    rawPayload: jsonb("raw_payload"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("payments_order_ref_unique").on(t.orderRef),
    index("payments_booking_idx").on(t.bookingId),
    index("payments_status_idx").on(t.status),
  ],
);

export const paymentEvents = pgTable(
  "payment_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    paymentId: uuid("payment_id").references(() => payments.id, { onDelete: "cascade" }),
    eventId: varchar("event_id", { length: 200 }).notNull(),
    type: varchar("type", { length: 60 }).notNull(),
    signatureValid: boolean("signature_valid").notNull().default(false),
    payload: jsonb("payload"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("payment_events_event_id_unique").on(t.eventId)],
);

/* -------------------------------------------------------------------------- */
/*  OPINIE                                                                    */
/* -------------------------------------------------------------------------- */

export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "set null" }),
    authorName: varchar("author_name", { length: 140 }).notNull(),
    rating: integer("rating").notNull(),
    content: text("content").notNull(),
    /** 'pending' | 'published' | 'rejected' */
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("reviews_property_idx").on(t.propertyId)],
);

/* -------------------------------------------------------------------------- */
/*  USTAWIENIA / POWIADOMIENIA / TELEGRAM                                     */
/* -------------------------------------------------------------------------- */

export const settings = pgTable("settings", {
  key: varchar("key", { length: 90 }).primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** 'booking_created' | 'payment_paid' | 'payment_failed' | 'review_created' | ... */
    type: varchar("type", { length: 60 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    body: text("body").notNull(),
    payload: jsonb("payload"),
    channel: varchar("channel", { length: 20 }).notNull().default("telegram"),
    /** 'pending' | 'sent' | 'failed' */
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    error: text("error"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notifications_status_idx").on(t.status)],
);

export const telegramAdmins = pgTable(
  "telegram_admins",
  {
    id: serial("id").primaryKey(),
    telegramUserId: varchar("telegram_user_id", { length: 40 }).notNull(),
    name: varchar("name", { length: 160 }),
    /** 'admin' | 'owner' */
    role: varchar("role", { length: 20 }).notNull().default("admin"),
    ownerId: uuid("owner_id").references(() => owners.id, { onDelete: "set null" }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("telegram_admins_user_unique").on(t.telegramUserId)],
);

export const telegramSessions = pgTable("telegram_sessions", {
  chatId: varchar("chat_id", { length: 40 }).primaryKey(),
  telegramUserId: varchar("telegram_user_id", { length: 40 }),
  state: varchar("state", { length: 60 }).notNull().default("idle"),
  data: jsonb("data").notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const telegramUpdates = pgTable("telegram_updates", {
  updateId: varchar("update_id", { length: 40 }).primaryKey(),
  processedAt: timestamp("processed_at", { withTimezone: true }).notNull().defaultNow(),
});

/* -------------------------------------------------------------------------- */
/*  RELACJE                                                                   */
/* -------------------------------------------------------------------------- */

export const propertiesRelations = relations(properties, ({ many, one }) => ({
  images: many(propertyImages),
  bookings: many(bookings),
  reviews: many(reviews),
  propertyAmenities: many(propertyAmenities),
  owner: one(owners, { fields: [properties.ownerId], references: [owners.id] }),
}));

export const propertyImagesRelations = relations(propertyImages, ({ one }) => ({
  property: one(properties, {
    fields: [propertyImages.propertyId],
    references: [properties.id],
  }),
}));

export const propertyAmenitiesRelations = relations(propertyAmenities, ({ one }) => ({
  property: one(properties, {
    fields: [propertyAmenities.propertyId],
    references: [properties.id],
  }),
  amenity: one(amenities, {
    fields: [propertyAmenities.amenityId],
    references: [amenities.id],
  }),
}));

export const bookingsRelations = relations(bookings, ({ one, many }) => ({
  property: one(properties, { fields: [bookings.propertyId], references: [properties.id] }),
  payments: many(payments),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  booking: one(bookings, { fields: [payments.bookingId], references: [bookings.id] }),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  property: one(properties, { fields: [reviews.propertyId], references: [properties.id] }),
}));
