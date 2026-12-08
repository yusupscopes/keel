import { Text } from "@react-email/components";
import { EmailButton, EmailLayout, paragraph } from "./layout";

export default function ResetPasswordEmail({ name, url }: { name: string; url: string }) {
  return (
    <EmailLayout preview="Reset your password" heading="Reset your password">
      <Text style={paragraph}>Hi {name}, someone asked to reset the password for your account.</Text>
      <EmailButton href={url}>Choose a new password</EmailButton>
      <Text style={paragraph}>This link expires in 1 hour. If it wasn&apos;t you, ignore this email.</Text>
    </EmailLayout>
  );
}
