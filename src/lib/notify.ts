import "server-only";

/**
 * Optional WhatsApp / SMS alert to the property when a guest orders.
 * Uses Twilio when TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM are set
 * (TWILIO_FROM like "whatsapp:+14155238886" for WhatsApp or "+1..." for SMS).
 * Never throws: an alert failure must not fail the guest's order.
 */
export async function sendOrderAlert(to: string | null | undefined, body: string) {
  const sid = process.env.TWILIO_ACCOUNT_SID, token = process.env.TWILIO_AUTH_TOKEN, from = process.env.TWILIO_FROM;
  if (!sid || !token || !from || !to) return;
  const dest = from.startsWith("whatsapp:") ? `whatsapp:${to}` : to;
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: { Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ From: from, To: dest, Body: body.slice(0, 1500) }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error("Order alert failed", res.status, await res.text());
  } catch (e) {
    console.error("Order alert failed", e);
  }
}
