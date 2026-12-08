import { Text } from "@react-email/components";
import { EmailButton, EmailLayout, paragraph } from "./layout";

export default function VerifyEmail({ name, url }: { name: string; url: string }) {
  return (
    <EmailLayout preview="Verify your email address" heading="Verify your email">
      <Text style={paragraph}>Hi {name}, confirm your email address to finish setting up your account.</Text>
      <EmailButton href={url}>Verify email</EmailButton>
      <Text style={paragraph}>If you didn&apos;t create an account, you can ignore this email.</Text>
    </EmailLayout>
  );
}
