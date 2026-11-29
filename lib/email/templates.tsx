/** The admissions and assignment emails (SPEC §13). Later phases add theirs here. */
import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Link,
  Preview,
  Text,
} from "react-email";
import { z } from "zod";
import { emailColours } from "./colors";
import { createLinkToken } from "./tokens";

const waitlistId = z.uuid();
const applicant = z.object({ name: z.string(), cohortName: z.string() });

const coursework = z.object({
  name: z.string(),
  assignmentTitle: z.string(),
  assignmentId: z.uuid(),
});

/** What each template needs. Stored with the queued email and checked again before sending. */
export const emailProps = {
  "waitlist-confirm": z.object({ waitlistId, cohortName: z.string().nullable() }),
  "applications-open": z.object({ waitlistId, cohortName: z.string() }),
  "application-received": applicant,
  "application-accepted": applicant,
  "application-waitlisted": applicant,
  "application-rejected": applicant,
  "assignment-approved": coursework,
  "changes-requested": coursework,
};

export type TemplateName = keyof typeof emailProps;
export type EmailPropsFor<T extends TemplateName> = z.infer<(typeof emailProps)[T]>;

export type EmailContext = {
  siteUrl: string;
  discordUrl: string;
  /** Signs the confirm and unsubscribe links. */
  secret: string;
  /** When the email was queued; link expiry counts from here, so retries render the same. */
  queuedAt: Date;
};

export const CONFIRM_LINK_DAYS = 7;

const { background, border, text: cream, muted, green } = emailColours;

const styles = {
  body: { backgroundColor: background, color: cream, fontFamily: "Arial, sans-serif" },
  // Also painted here: some email apps drop the body's background, and the text is light.
  container: { backgroundColor: background, maxWidth: "560px", padding: "32px 28px" },
  // The white logo, with room around it as tall as its "≡" mark. Its text shows if
  // the email app blocks images.
  logo: { color: cream, display: "block", fontSize: "16px", fontWeight: "bold" },
  label: {
    color: green,
    fontFamily: "monospace",
    fontSize: "12px",
    letterSpacing: "0.2em",
    margin: "28px 0 24px",
    textTransform: "uppercase" as const,
    borderTop: `1px solid ${border}`,
    paddingTop: "16px",
  },
  heading: { color: cream, fontSize: "28px", lineHeight: "1.15" },
  text: { color: cream, fontSize: "16px", lineHeight: "1.6" },
  button: {
    backgroundColor: green,
    borderRadius: "999px",
    color: background,
    fontWeight: "bold",
    padding: "13px 24px",
  },
  link: { color: green },
  small: { color: muted, fontSize: "13px", lineHeight: "1.5", marginTop: "32px" },
};

type Content = {
  subject: string;
  heading: string;
  paragraphs: string[];
  /** A numbered checklist, for the welcome email. */
  steps?: string[];
  action?: { label: string; url: string };
  unsubscribeUrl?: string;
};

function Layout({ content, siteUrl }: { content: Content; siteUrl: string }) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{content.paragraphs[0] ?? content.heading}</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Img
            src={`${siteUrl}/brand/solana-foundation-logo-white.png`}
            alt="Solana Foundation"
            width="174"
            height="28"
            style={styles.logo}
          />
          <Text style={styles.label}>School</Text>
          <Heading as="h1" style={styles.heading}>
            {content.heading}
          </Heading>
          {content.paragraphs.map((paragraph) => (
            <Text key={paragraph} style={styles.text}>
              {paragraph}
            </Text>
          ))}
          {content.steps?.map((step, index) => (
            <Text key={step} style={styles.text}>
              {index + 1}. {step}
            </Text>
          ))}
          {content.action && (
            <Button href={content.action.url} style={styles.button}>
              {content.action.label}
            </Button>
          )}
          <Text style={styles.small}>
            {content.unsubscribeUrl ? (
              <>
                Don&apos;t want these emails?{" "}
                <Link href={content.unsubscribeUrl} style={styles.link}>
                  Unsubscribe
                </Link>
              </>
            ) : (
              "Questions? Ask us on Discord."
            )}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

const waitlistLink = (context: EmailContext, page: "confirm" | "unsubscribe", id: string) => {
  const expires =
    page === "confirm"
      ? new Date(context.queuedAt.getTime() + CONFIRM_LINK_DAYS * 86_400_000)
      : null;
  const token = createLinkToken(context.secret, `waitlist-${page}`, id, expires);
  return `${context.siteUrl}/waitlist/${page}?token=${encodeURIComponent(token)}`;
};

const builders: {
  [T in TemplateName]: (props: EmailPropsFor<T>, context: EmailContext) => Content;
} = {
  "waitlist-confirm": ({ waitlistId: id, cohortName }, context) => ({
    subject: "Confirm your Solana School waitlist spot",
    heading: "One more step",
    paragraphs: [
      `Confirm your email and we'll tell you when applications open${cohortName ? ` for ${cohortName}` : ""}.`,
      `The link works for ${CONFIRM_LINK_DAYS} days. If you didn't sign up, ignore this email and you won't hear from us.`,
    ],
    action: { label: "Confirm my email", url: waitlistLink(context, "confirm", id) },
  }),
  "applications-open": ({ waitlistId: id, cohortName }, context) => ({
    subject: `Applications are open: ${cohortName}`,
    heading: "Applications are open",
    paragraphs: [`You asked us to tell you. You can now apply for ${cohortName}.`],
    action: { label: "Apply now", url: `${context.siteUrl}/apply` },
    unsubscribeUrl: waitlistLink(context, "unsubscribe", id),
  }),
  "application-received": ({ name, cohortName }, context) => ({
    subject: `We got your application: ${cohortName}`,
    heading: "Application received",
    paragraphs: [
      `Hi ${name}, thanks for applying to ${cohortName}.`,
      "We'll email you when there's a decision. You can edit your application until applications close.",
    ],
    action: { label: "See my application", url: `${context.siteUrl}/dashboard` },
  }),
  "application-accepted": ({ name, cohortName }, context) => ({
    subject: `You're in: ${cohortName}`,
    heading: "You're in!",
    paragraphs: [`Hi ${name}, you've been accepted to ${cohortName}. Before the first session:`],
    steps: [
      `Join our Discord: ${context.discordUrl}`,
      "Link your GitHub account (for assignments) and a Solana wallet (for your certificate).",
      "Set your name in our Discord server to something we'll recognise.",
    ],
    action: { label: "Open my dashboard", url: `${context.siteUrl}/dashboard` },
  }),
  "application-waitlisted": ({ name, cohortName }, context) => ({
    subject: `Your application: ${cohortName}`,
    heading: "You're on the waitlist",
    paragraphs: [
      `Hi ${name}, we've placed your application for ${cohortName} on the waitlist.`,
      "We'll email you if a place opens up. In the meantime, you're welcome on our Discord.",
    ],
    action: { label: "Join Discord", url: context.discordUrl },
  }),
  "application-rejected": ({ name, cohortName }, context) => ({
    subject: `Your application: ${cohortName}`,
    heading: "Thank you for applying",
    paragraphs: [
      `Hi ${name}, we can't offer you a place in ${cohortName} this time.`,
      "This isn't a judgement on what you can build. We'd be glad to see you apply to a future class, and our Discord is open to everyone.",
    ],
    action: { label: "Join Discord", url: context.discordUrl },
  }),
  "assignment-approved": ({ name, assignmentTitle, assignmentId }, context) => ({
    subject: `Approved: ${assignmentTitle}`,
    heading: "Assignment approved",
    paragraphs: [`Hi ${name}, your work for “${assignmentTitle}” was approved. Nice one.`],
    action: {
      label: "See the assignment",
      url: `${context.siteUrl}/dashboard/assignments/${assignmentId}`,
    },
  }),
  "changes-requested": ({ name, assignmentTitle, assignmentId }, context) => ({
    subject: `Changes requested: ${assignmentTitle}`,
    heading: "Changes requested",
    paragraphs: [
      `Hi ${name}, a reviewer asked for changes to your work for “${assignmentTitle}”.`,
      "Read the feedback, then push new commits to the same pull request.",
    ],
    action: {
      label: "Read the feedback",
      url: `${context.siteUrl}/dashboard/assignments/${assignmentId}`,
    },
  }),
};

/** Throws if the stored props don't fit the template. */
export function buildEmail(template: string, props: unknown, context: EmailContext) {
  if (!Object.hasOwn(emailProps, template)) throw new Error(`Unknown email template: ${template}`);
  const name = template as TemplateName;
  const build = builders[name] as (props: unknown, context: EmailContext) => Content;
  const content = build(emailProps[name].parse(props), context);
  return {
    subject: content.subject,
    react: <Layout content={content} siteUrl={context.siteUrl} />,
    headers: content.unsubscribeUrl
      ? { "List-Unsubscribe": `<${content.unsubscribeUrl}>` }
      : undefined,
  };
}
