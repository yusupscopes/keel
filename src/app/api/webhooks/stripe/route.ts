import { billing } from "@/kit/billing";
import { logger } from "@/kit/logger";

/** Point your Stripe webhook here: stripe listen --forward-to localhost:3000/api/webhooks/stripe */
export async function POST(request: Request) {
  try {
    await billing.handleWebhook(request);
    return Response.json({ received: true });
  } catch (e) {
    logger.error("[billing] webhook error", { error: String(e) });
    return Response.json({ error: "Webhook error" }, { status: 400 });
  }
}
