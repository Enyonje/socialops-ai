
import Stripe from "stripe";
import { z } from "zod";
import { prisma } from "../db.js";

const stripeClient = () => {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("Stripe is not configured. Set STRIPE_SECRET_KEY.");
  return new Stripe(process.env.STRIPE_SECRET_KEY);
};

const plans = {
  growth: { env: "STRIPE_PRICE_GROWTH_MONTHLY", label: "SocialOps Growth" },
  agency: { env: "STRIPE_PRICE_AGENCY_MONTHLY", label: "SocialOps Agency" },
  scale: { env: "STRIPE_PRICE_SCALE_MONTHLY", label: "SocialOps Scale" },
};

function appUrl() {
  return (process.env.APP_URL || process.env.WEB_ORIGIN?.split(",")[0] || "http://localhost:5173").replace(/\/$/, "");
}

function subscriptionFields(subscription) {
  const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id;
  return {
    email: subscription.metadata?.customerEmail || "",
    organizationId: subscription.metadata?.organizationId || null,
    plan: subscription.metadata?.plan || "growth",
    status: subscription.status,
    stripeCustomerId: customerId,
    stripeSubscriptionId: subscription.id,
    currentPeriodEnd: subscription.current_period_end ? new Date(subscription.current_period_end * 1000) : null,
    cancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
  };
}

async function persistSubscription(subscription, emailFromCheckout) {
  const fields = subscriptionFields(subscription);
  if (!fields.email) fields.email = emailFromCheckout || "";
  if (!fields.email || !fields.stripeCustomerId) return;
  await prisma.billingSubscription.upsert({
    where: { stripeSubscriptionId: fields.stripeSubscriptionId },
    create: fields,
    update: {
      email: fields.email,
      organizationId: fields.organizationId,
      plan: fields.plan,
      status: fields.status,
      stripeCustomerId: fields.stripeCustomerId,
      currentPeriodEnd: fields.currentPeriodEnd,
      cancelAtPeriodEnd: fields.cancelAtPeriodEnd,
    },
  });
}

export async function registerStripeRoutes(app) {
  app.post("/api/v1/billing/checkout", async (req, reply) => {
    const input = z.object({
      plan: z.enum(["growth", "agency", "scale"]),
      email: z.string().email(),
      organizationId: z.string().optional(),
    }).parse(req.body || {});
    const stripe = stripeClient();
    const plan = plans[input.plan];
    const priceId = process.env[plan.env];
    if (!priceId) return reply.code(503).send({ error: `Missing ${plan.env}. Add your Stripe recurring Price ID to the API environment.` });

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer_email: input.email,
      line_items: [{ price: priceId, quantity: 1 }],
      allow_promotion_codes: true,
      billing_address_collection: "auto",
      success_url: `${appUrl()}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl()}/pricing?checkout=cancelled`,
      client_reference_id: input.organizationId,
      metadata: { plan: input.plan, customerEmail: input.email, organizationId: input.organizationId || "" },
      subscription_data: {
        metadata: { plan: input.plan, customerEmail: input.email, organizationId: input.organizationId || "" },
      },
    });
    return { url: session.url, sessionId: session.id };
  });

  app.post("/api/v1/billing/webhook", { config: { rawBody: true } }, async (req, reply) => {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) return reply.code(503).send({ error: "Stripe webhook is not configured." });
    const signature = req.headers["stripe-signature"];
    if (!signature || !req.rawBody) return reply.code(400).send({ error: "Missing Stripe signature or raw request body." });

    let event;
    try {
      event = stripeClient().webhooks.constructEvent(req.rawBody, signature, secret);
    } catch (error) {
      req.log.warn({ err: error }, "Stripe webhook signature verification failed");
      return reply.code(400).send({ error: "Invalid Stripe webhook signature." });
    }

    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      if (session.subscription) {
        const subscription = await stripeClient().subscriptions.retrieve(session.subscription);
        await persistSubscription(subscription, session.customer_details?.email || session.customer_email);
      }
    } else if (event.type === "customer.subscription.created" ||
               event.type === "customer.subscription.updated" ||
               event.type === "customer.subscription.deleted") {
      await persistSubscription(event.data.object);
    }

    return { received: true };
  });
}
