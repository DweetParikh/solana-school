import Link from "next/link";
import { Avatar } from "@/components/brand/avatar";
import { signOutAction } from "@/lib/auth/actions";
import { getCurrentViewer } from "@/lib/auth/require-role";

/** The signed-in avatar menu (SPEC §5.1). Renders nothing for visitors. */
export async function UserMenu() {
  const viewer = await getCurrentViewer();
  if (!viewer) return null;
  const name = viewer.name || "Account";
  const item = "block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-bg";

  return (
    <details className="relative">
      <summary
        className="cursor-pointer list-none rounded-full [&::-webkit-details-marker]:hidden"
        aria-label={`Account menu for ${name}`}
      >
        {/* Initials only: provider avatar hosts aren't allowed image sources. */}
        <Avatar name={name} ring="green" size={40} />
      </summary>
      <div className="absolute top-12 left-0 z-50 w-48 rounded-xl border border-line bg-bg-raised p-1.5 shadow-card lg:right-0 lg:left-auto">
        <p className="truncate px-3 py-2 font-mono text-xs text-muted">{name}</p>
        <Link href="/dashboard" className={item}>
          Dashboard
        </Link>
        <Link href="/settings/accounts" className={item}>
          Accounts
        </Link>
        <form action={signOutAction}>
          <button type="submit" className={`${item} cursor-pointer`}>
            Sign out
          </button>
        </form>
      </div>
    </details>
  );
}
