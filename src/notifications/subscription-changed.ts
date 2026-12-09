import { defineNotification } from "@/kit/notifications";

export const subscriptionChanged = defineNotification<{ planName: string; status: string }>({
  type: "subscription-changed",
  via: ["database", "mail", "broadcast"],
  queue: true,
  toDatabase: (_user, { planName, status }) => ({
    title: `Your team is now on ${planName}`,
    body: `Subscription status: ${status}.`,
    actionUrl: "/settings/billing",
  }),
});
