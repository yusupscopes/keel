import { Text } from "@react-email/components";
import { EmailButton, EmailLayout, paragraph } from "./layout";

/** Generic template used by notifications that don't ship their own email. */
export default function NotificationEmail({
  title,
  body,
  actionUrl,
  actionText = "View",
}: {
  title: string;
  body: string;
  actionUrl?: string;
  actionText?: string;
}) {
  return (
    <EmailLayout preview={title} heading={title}>
      <Text style={paragraph}>{body}</Text>
      {actionUrl ? <EmailButton href={actionUrl}>{actionText}</EmailButton> : null}
    </EmailLayout>
  );
}
