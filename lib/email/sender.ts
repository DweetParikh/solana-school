import { Resend } from "resend";

export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
  /** Lets the provider drop a repeat if we retry after it already accepted the email. */
  idempotencyKey: string;
};

export type Sender = {
  /** "resend" really sends; "terminal" only prints; "none" means email isn't set up. */
  kind: "resend" | "terminal" | "none";
  send: (email: OutgoingEmail) => Promise<void>;
};

export function chooseSender(config: {
  apiKey?: string;
  from?: string;
  production: boolean;
  print?: (message: string) => void;
}): Sender {
  const { apiKey, from, production, print = console.info } = config;
  if (apiKey && from) {
    const resend = new Resend(apiKey);
    return {
      kind: "resend",
      send: async ({ to, idempotencyKey, ...message }) => {
        const { error } = await resend.emails.send({ from, to, ...message }, { idempotencyKey });
        // The SDK returns failures instead of throwing them.
        if (error) throw new Error(`${error.name}: ${error.message}`);
      },
    };
  }
  if (!production) {
    // Development only: the output holds addresses and sign-up links.
    return {
      kind: "terminal",
      send: async ({ to, subject, text }) => {
        print(
          `\n--- Email (not sent: Resend isn't set up) ---\nTo: ${to}\nSubject: ${subject}\n\n${text}\n--- end of email ---\n`,
        );
      },
    };
  }
  return {
    kind: "none",
    send: async () => {
      throw new Error("Email isn't set up: add RESEND_API_KEY and EMAIL_FROM.");
    },
  };
}
