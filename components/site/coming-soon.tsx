import { EmptyState } from "@/components/brand/empty-state";
import { PillButton } from "@/components/brand/pill-button";
import { env } from "@/lib/env";

/** For pages whose features arrive in a later build phase, so no link leads to a 404. */
export function ComingSoon({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="wrap max-w-2xl pt-20">
      <h1 className="sr-only">{title}</h1>
      <EmptyState
        title={`${title} is coming soon`}
        action={<PillButton href={env.NEXT_PUBLIC_DISCORD_INVITE_URL}>Join Discord</PillButton>}
      >
        {children}
      </EmptyState>
    </div>
  );
}
