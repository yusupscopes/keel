import { Text } from "@react-email/components";
import { EmailButton, EmailLayout, paragraph } from "./layout";

export default function WelcomeEmail({ name, url }: { name: string; url: string }) {
  return (
    <EmailLayout preview="Welcome aboard!" heading={`Welcome, ${name}!`}>
      <Text style={paragraph}>Thanks for signing up. Your workspace is ready.</Text>
      <EmailButton href={url}>Open dashboard</EmailButton>
    </EmailLayout>
  );
}
