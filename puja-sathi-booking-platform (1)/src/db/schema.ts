import { pgTable, serial, text, integer, boolean, timestamp, date, uniqueIndex, index } from "drizzle-orm/pg-core";

export const admins = pgTable("admins", {
  id: serial("id").primaryKey(), email: text("email").notNull().unique(), passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("admin"), createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
export const adminSessions = pgTable("admin_sessions", {
  tokenHash: text("token_hash").primaryKey(), adminId: integer("admin_id").notNull().references(() => admins.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
export const resetTokens = pgTable("reset_tokens", {
  tokenHash: text("token_hash").primaryKey(), adminId: integer("admin_id").notNull().references(() => admins.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(), used: boolean("used").notNull().default(false),
});
export const loginAttempts = pgTable("login_attempts", {
  id: serial("id").primaryKey(), key: text("key").notNull(), createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("login_attempts_key_time_idx").on(t.key, t.createdAt)]);
export const pujas = pgTable("pujas", {
  id: serial("id").primaryKey(), name: text("name").notNull(), slug: text("slug").notNull().unique(), category: text("category").notNull().default("Traditional Puja"),
  image: text("image").notNull().default("/images/lakshmi-puja.jpg"), description: text("description").notNull(), benefits: text("benefits").notNull().default(""),
  duration: text("duration").notNull().default("2–3 hours"), samagri: text("samagri").notNull().default(""), ritualDetails: text("ritual_details").notNull().default(""),
  instructions: text("instructions").notNull().default(""), startingPrice: integer("starting_price").notNull().default(0),
  active: boolean("active").notNull().default(true), popular: boolean("popular").notNull().default(false), createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
export const pujaPackages = pgTable("puja_packages", {
  id: serial("id").primaryKey(), pujaId: integer("puja_id").notNull().references(() => pujas.id, { onDelete: "cascade" }),
  type: text("type").notNull(), name: text("name").notNull(), description: text("description").notNull(), inclusions: text("inclusions").notNull(),
  price: integer("price").notNull().default(0), active: boolean("active").notNull().default(true),
}, (t) => [uniqueIndex("puja_package_type_idx").on(t.pujaId, t.type)]);
export const brahmins = pgTable("brahmins", {
  id: serial("id").primaryKey(), name: text("name").notNull(), image: text("image").notNull().default("/images/brahmin.jpg"),
  experience: integer("experience").notNull().default(0), languages: text("languages").notNull(), specialisations: text("specialisations").notNull(),
  description: text("description").notNull().default(""), qualifications: text("qualifications").notNull().default(""), location: text("location").notNull().default("Kolkata & nearby areas"),
  available: boolean("available").notNull().default(true), active: boolean("active").notNull().default(true), createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
export const brahminSpecialisations = pgTable("brahmin_specialisations", {
  id: serial("id").primaryKey(), brahminId: integer("brahmin_id").notNull().references(() => brahmins.id, { onDelete: "cascade" }),
  pujaId: integer("puja_id").notNull().references(() => pujas.id, { onDelete: "cascade" }),
}, (t) => [uniqueIndex("brahmin_puja_idx").on(t.brahminId, t.pujaId)]);
export const timeSlots = pgTable("time_slots", {
  id: serial("id").primaryKey(), label: text("label").notNull(), capacity: integer("capacity").notNull().default(1), active: boolean("active").notNull().default(true),
});
export const blockedSlots = pgTable("blocked_slots", {
  id: serial("id").primaryKey(), date: date("date", { mode: "string" }).notNull(),
  slotId: integer("slot_id").references(() => timeSlots.id, { onDelete: "cascade" }),
  brahminId: integer("brahmin_id").references(() => brahmins.id, { onDelete: "cascade" }), reason: text("reason").notNull().default(""),
});
export const events = pgTable("events", {
  id: serial("id").primaryKey(), name: text("name").notNull(), image: text("image").notNull().default("/images/festival.jpg"), description: text("description").notNull(),
  eventDate: date("event_date", { mode: "string" }).notNull(), deadline: date("deadline", { mode: "string" }), location: text("location").notNull().default("At your home"),
  packageDetails: text("package_details").notNull().default(""), availableSlots: text("available_slots").notNull().default(""), information: text("information").notNull().default(""), active: boolean("active").notNull().default(true),
});
export const customers = pgTable("customers", {
  id: serial("id").primaryKey(), name: text("name").notNull(), phone: text("phone").notNull(), whatsapp: text("whatsapp").notNull().default(""), email: text("email").notNull(),
  address: text("address").notNull(), city: text("city").notNull(), pin: text("pin").notNull(), createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("customers_phone_idx").on(t.phone)]);
export const bookings = pgTable("bookings", {
  id: serial("id").primaryKey(), reference: text("reference").notNull().unique(), requestKey: text("request_key").unique(), customerId: integer("customer_id").notNull().references(() => customers.id),
  pujaId: integer("puja_id").references(() => pujas.id, { onDelete: "set null" }), packageId: integer("package_id").references(() => pujaPackages.id, { onDelete: "set null" }),
  brahminId: integer("brahmin_id").references(() => brahmins.id, { onDelete: "set null" }), slotId: integer("slot_id").references(() => timeSlots.id, { onDelete: "set null" }),
  pujaName: text("puja_name").notNull(), packageName: text("package_name").notNull(), packageInclusions: text("package_inclusions").notNull(), price: integer("price").notNull().default(0),
  brahminName: text("brahmin_name").notNull().default("Assign by Puja Sathi"), bookingDate: date("booking_date", { mode: "string" }).notNull(), slotLabel: text("slot_label").notNull(),
  participants: integer("participants").notNull().default(1), instructions: text("instructions").notNull().default(""), internalNotes: text("internal_notes").notNull().default(""),
  status: text("status").notNull().default("New"), cancellationRequested: boolean("cancellation_requested").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(), updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("booking_date_slot_idx").on(t.bookingDate, t.slotId), index("booking_brahmin_date_idx").on(t.brahminId, t.bookingDate), index("booking_customer_idx").on(t.customerId)]);
export const statusHistory = pgTable("booking_status_history", {
  id: serial("id").primaryKey(), bookingId: integer("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }), status: text("status").notNull(),
  note: text("note").notNull().default(""), createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
export const emailLogs = pgTable("email_notification_logs", {
  id: serial("id").primaryKey(), bookingId: integer("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }), type: text("type").notNull(), recipient: text("recipient").notNull(),
  status: text("status").notNull().default("pending"), attempts: integer("attempts").notNull().default(0), lastError: text("last_error").notNull().default(""),
  sentAt: timestamp("sent_at", { withTimezone: true }), updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("email_booking_type_idx").on(t.bookingId, t.type)]);
export const settings = pgTable("website_settings", { key: text("key").primaryKey(), value: text("value").notNull() });
export const testimonials = pgTable("testimonials", {
  id: serial("id").primaryKey(), name: text("name").notNull(), location: text("location").notNull().default(""), quote: text("quote").notNull(), rating: integer("rating").notNull().default(5), active: boolean("active").notNull().default(true),
});
export const media = pgTable("media", { id: serial("id").primaryKey(), mime: text("mime").notNull(), data: text("data").notNull(), createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull() });
