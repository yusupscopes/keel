import { defineNotification } from "@/kit/notifications";

export const welcomeNotification = defineNotification({
  type: "welcome",
  via: ["database", "broadcast"],
  toDatabase: (user) => ({
    title: `Welcome, ${user.name.split(" ")[0]}!`,
    body: "Your account is ready. Invite your team or explore the dashboard.",
    actionUrl: "/settings/team",
  }),
});
