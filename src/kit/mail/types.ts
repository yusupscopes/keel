export type MailMessage = {
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  from?: string;
  replyTo?: string;
  cc?: string | string[];
  bcc?: string | string[];
  attachments?: { filename: string; content: string; encoding?: "base64" }[];
};

export interface MailDriver {
  send(message: MailMessage & { from: string }): Promise<{ id?: string }>;
}
