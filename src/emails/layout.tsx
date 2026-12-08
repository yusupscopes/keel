import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import type { ReactNode } from "react";

const appName = process.env.APP_NAME ?? "NextKit";

/** Shared email shell. Every template in src/emails wraps itself in this. */
export function EmailLayout({
  preview,
  heading,
  children,
}: {
  preview: string;
  heading: string;
  children: ReactNode;
}) {
  return (
    <Html>
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: "#f6f6f6", fontFamily: "Helvetica, Arial, sans-serif" }}>
        <Container
          style={{ backgroundColor: "#ffffff", margin: "40px auto", padding: "32px", borderRadius: 8, maxWidth: 520 }}
        >
          <Text style={{ fontSize: 14, fontWeight: 700, color: "#111" }}>{appName}</Text>
          <Heading style={{ fontSize: 22, color: "#111" }}>{heading}</Heading>
          {children}
          <Hr style={{ borderColor: "#eee", margin: "24px 0" }} />
          <Text style={{ fontSize: 12, color: "#888" }}>
            You received this email because of your account at {appName}.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

export function EmailButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Section style={{ margin: "24px 0" }}>
      <Button
        href={href}
        style={{ backgroundColor: "#111", color: "#fff", padding: "12px 20px", borderRadius: 6, fontSize: 14 }}
      >
        {children}
      </Button>
    </Section>
  );
}

export const paragraph = { fontSize: 14, lineHeight: "22px", color: "#333" };
