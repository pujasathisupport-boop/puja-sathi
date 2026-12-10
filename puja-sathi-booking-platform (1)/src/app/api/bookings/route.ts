import { bookingSchema, createBooking } from "@/lib/booking";
import { sendBookingNotifications } from "@/lib/email";
import { clientIp, rateLimit, sameOrigin } from "@/lib/security";
export async function POST(req: Request) {
  try {
    if (!sameOrigin(req)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
    if (!(await rateLimit(`booking:${clientIp(req)}`, 15, 60))) return Response.json({ error: "Too many requests. Please try again later." }, { status: 429 });
    const parsed = bookingSchema.safeParse(await req.json());
    if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message || "Please check your details." }, { status: 400 });
    if (process.env.TURNSTILE_SECRET_KEY) {
      const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY, response: parsed.data.turnstileToken || "", remoteip: clientIp(req) });
      const result = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body }).then(r => r.json());
      if (!result.success) return Response.json({ error: "Please complete the security check." }, { status: 400 });
    }
    const result = await createBooking(parsed.data);
    await sendBookingNotifications(result.booking.id);
    return Response.json({ reference: result.booking.reference, message: "Your booking has been submitted." }, { status: 201 });
  } catch (error) {
    console.error("Booking error", error);
    return Response.json({ error: error instanceof Error && /available|valid date/.test(error.message) ? error.message : "We could not submit your booking. Please try again." }, { status: 400 });
  }
}
