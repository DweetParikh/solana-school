import { EmptyState } from "@/components/brand/empty-state";
import { PillButton, pillStyles } from "@/components/brand/pill-button";

/**
 * The page an emailed link opens. Nothing changes until the button is pressed, because
 * mail scanners open links on their own.
 */
export function LinkAction({
  token,
  result,
  action,
  title,
  explain,
  button,
  done,
}: {
  token?: string;
  result?: string;
  action: (data: FormData) => Promise<void>;
  title: string;
  explain: string;
  button: string;
  done: { title: string; text: string };
}) {
  const home = (
    <PillButton href="/" variant="secondary">
      Back to the homepage
    </PillButton>
  );

  if (result === "done") {
    return (
      <EmptyState title={done.title} action={home}>
        {done.text}
      </EmptyState>
    );
  }
  if (result === "invalid" || !token) {
    return (
      <EmptyState title="This link doesn't work" action={home}>
        It may have expired or been copied incompletely. Sign up again on the homepage to get a new
        one.
      </EmptyState>
    );
  }
  return (
    <EmptyState
      title={title}
      action={
        <form action={action}>
          <input type="hidden" name="token" value={token} />
          <button type="submit" className={pillStyles()}>
            {button}
          </button>
        </form>
      }
    >
      {explain}
    </EmptyState>
  );
}
