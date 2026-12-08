import { Text } from "@react-email/components";
import { EmailButton, EmailLayout, paragraph } from "./layout";

export default function TeamInvitationEmail({
  inviterName,
  teamName,
  role,
  url,
}: {
  inviterName: string;
  teamName: string;
  role: string;
  url: string;
}) {
  return (
    <EmailLayout preview={`Join ${teamName}`} heading={`You're invited to ${teamName}`}>
      <Text style={paragraph}>
        {inviterName} invited you to join <strong>{teamName}</strong> as {role}.
      </Text>
      <EmailButton href={url}>Accept invitation</EmailButton>
    </EmailLayout>
  );
}
