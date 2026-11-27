/**
 * SPEC §4.3. Nothing links here. The wording stays generic, so a visitor who finds it
 * learns nothing about what's behind it.
 */
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { OAuthButton } from "@/components/auth/oauth-button";
import { staffHref } from "@/lib/admin/href";
import { otpauthUrl } from "@/lib/admin/totp";
import { pendingSecret } from "@/lib/admin/two-factor";
import { signOutAction } from "@/lib/auth/actions";
import { getStaffContext } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import { env } from "@/lib/env";
import { CodeForm } from "./code-form";

function SignOut({ label }: { label: string }) {
  return (
    <form action={signOutAction} className="mt-6">
      <button type="submit" className="cursor-pointer text-sm underline hover:text-green">
        {label}
      </button>
    </form>
  );
}

async function Enrol({ userId, account }: { userId: string; account: string }) {
  const secret = await pendingSecret(getDb(), userId, env.ENCRYPTION_KEY!);
  if (!secret) return <CodeForm label="Verify" />;
  const qr = await QRCode.toDataURL(otpauthUrl(secret, account), { margin: 2, width: 220 });
  return (
    <>
      <p className="mt-4 text-muted">
        Set up a second step. Scan this with an authenticator app (such as Google Authenticator,
        Microsoft Authenticator or 1Password), then enter the code it shows.
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element -- a data: URI made here */}
      <img
        src={qr}
        alt="QR code for your authenticator app"
        width={220}
        height={220}
        className="mt-5 rounded-lg"
      />
      <p className="mt-3 text-sm text-muted">
        Can&apos;t scan it? Enter this key by hand:{" "}
        <code className="font-mono break-all text-cream">{secret}</code>
      </p>
      <CodeForm label="Finish setup" />
    </>
  );
}

export default async function Page() {
  const { state, viewer } = await getStaffContext();
  if (state === "ready") redirect(staffHref());

  let body: React.ReactNode;
  if (!env.AUTH_SECRET) {
    body = <p className="mt-4 text-muted">Sign-in isn&apos;t available.</p>;
  } else if (state === "signed_out" || !viewer) {
    body = (
      <div className="mt-6 space-y-3">
        {(["google", "github"] as const).map((provider) => (
          <OAuthButton
            key={provider}
            provider={provider}
            label={`Continue with ${provider === "google" ? "Google" : "GitHub"}`}
            callbackUrl={staffHref("/login")}
          />
        ))}
      </div>
    );
  } else if (state === "not_authorized") {
    body = (
      <>
        <p className="mt-4 text-muted">Not authorized.</p>
        <SignOut label="Sign out" />
      </>
    );
  } else if (state === "wrong_provider") {
    body = (
      <>
        <p className="mt-4 text-muted">Sign out, then sign in again with Google or GitHub.</p>
        <SignOut label="Sign out" />
      </>
    );
  } else if (!env.ENCRYPTION_KEY) {
    // Only reached by allowlisted staff.
    body = (
      <p className="mt-4 text-muted">
        <code>ENCRYPTION_KEY</code> is missing or shorter than 32 characters. See the README.
      </p>
    );
  } else if (state === "needs_enrolment") {
    body = <Enrol userId={viewer.id} account={viewer.email ?? viewer.name ?? "staff"} />;
  } else {
    body = (
      <>
        <p className="mt-4 text-muted">Enter the code from your authenticator app.</p>
        <CodeForm label="Verify" />
      </>
    );
  }

  return (
    <main className="wrap max-w-md! py-16">
      <h1 className="font-display text-5xl uppercase">Sign in</h1>
      {body}
    </main>
  );
}
