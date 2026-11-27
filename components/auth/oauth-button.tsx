import { FaGithub, FaGoogle, FaXTwitter } from "react-icons/fa6";
import { pillStyles } from "@/components/brand/pill-button";
import { startOAuth } from "@/lib/auth/actions";
import { oauthKeys } from "@/lib/auth/env";
import type { OAuthProvider } from "@/lib/auth/providers";

const icons = { github: FaGithub, twitter: FaXTwitter, google: FaGoogle };

export function OAuthButton({
  provider,
  label,
  callbackUrl,
}: {
  provider: OAuthProvider;
  label: string;
  callbackUrl: string;
}) {
  const configured = Boolean(oauthKeys[provider]);
  const Icon = icons[provider];
  return (
    <form action={startOAuth}>
      <input type="hidden" name="provider" value={provider} />
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <button
        type="submit"
        disabled={!configured}
        className={pillStyles({ variant: "cream", disabled: !configured, className: "w-full" })}
      >
        <Icon aria-hidden="true" className="size-5" />
        {label}
        {!configured && " (not set up yet)"}
      </button>
    </form>
  );
}
