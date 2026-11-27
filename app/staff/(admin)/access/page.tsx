import { ConfirmButton } from "@/components/admin/confirm-button";
import { AdminShell } from "@/components/admin/shell";
import {
  buttonClass,
  cardClass,
  dangerButtonClass,
  inputClass,
  primaryButtonClass,
} from "@/components/admin/ui";
import { listStaff } from "@/lib/admin/staff";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import {
  addStaffAction,
  changeRoleAction,
  removeStaffAction,
  resetAuthenticatorAction,
} from "../actions";

const notices: Record<string, string> = {
  granted: "Added, and the role is active.",
  waiting: "Added to the allowlist. They haven't signed in yet: after they do, press “Apply role”.",
  updated: "Role updated.",
  removed: "Removed.",
  reset: "Authenticator reset. They'll set up a new one at their next sign-in.",
};

function RoleSelect({ value }: { value: string }) {
  return (
    <select name="role" defaultValue={value} aria-label="Role" className={`${inputClass} w-auto!`}>
      <option value="ta">TA</option>
      <option value="mentor">Mentor</option>
    </select>
  );
}

export default async function Page({ searchParams }: PageProps<"/staff/access">) {
  const viewer = await requireStaff("mentor");
  const entries = await listStaff(getDb());
  const { done, error } = await searchParams;
  const notice = typeof done === "string" ? notices[done] : undefined;

  return (
    <AdminShell
      viewer={viewer}
      path="/access"
      title="Staff & roles"
      intro="Staff access needs both an allowlist entry and a role. Email entries only match an address proved by Google."
    >
      {notice && (
        <p role="status" className="mb-4 rounded-lg border border-green p-3 text-green">
          {notice}
        </p>
      )}
      {typeof error === "string" && (
        <p role="alert" className="mb-4 rounded-lg border border-orange p-3 text-orange">
          {error.slice(0, 200)}
        </p>
      )}

      <form action={addStaffAction} className={`${cardClass} flex flex-wrap items-end gap-3`}>
        <label className="text-sm font-bold">
          Match by
          <select name="kind" className={`${inputClass} mt-1 block`}>
            <option value="github">GitHub username</option>
            <option value="email">Google email</option>
          </select>
        </label>
        <label className="min-w-48 flex-1 text-sm font-bold">
          Username or email
          <input name="value" required maxLength={254} className={`${inputClass} mt-1`} />
        </label>
        <RoleSelect value="ta" />
        <button type="submit" className={primaryButtonClass}>
          Add
        </button>
      </form>

      <ul className="mt-6 space-y-3">
        {entries.map((entry) => (
          <li key={entry.id} className={cardClass}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p>
                <b className="break-all">{entry.identity.value}</b>{" "}
                <span className="text-sm text-muted">
                  ({entry.identity.kind === "github" ? "GitHub" : "email"})
                </span>
              </p>
              <div className="flex flex-wrap gap-2">
                <form action={changeRoleAction} className="flex gap-2">
                  <input type="hidden" name="entryId" value={entry.id} />
                  <RoleSelect value={entry.intendedRole} />
                  <button type="submit" className={buttonClass}>
                    Apply role
                  </button>
                </form>
                <form action={removeStaffAction}>
                  <input type="hidden" name="entryId" value={entry.id} />
                  <ConfirmButton
                    message={`Remove ${entry.identity.value} from staff?`}
                    className={dangerButtonClass}
                  >
                    Remove
                  </ConfirmButton>
                </form>
              </div>
            </div>
            {entry.users.length === 0 && (
              <p className="mt-2 text-sm text-yellow">Hasn&apos;t signed in yet.</p>
            )}
            {entry.users.map((user) => (
              <div key={user.id} className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                <span className="text-muted">
                  {user.name ?? "Unnamed"} · {user.staffRole ?? "no role yet"} ·{" "}
                  {user.hasAuthenticator ? "authenticator set up" : "no authenticator"}
                </span>
                {user.hasAuthenticator && user.id !== viewer.id && (
                  <form action={resetAuthenticatorAction}>
                    <input type="hidden" name="userId" value={user.id} />
                    <ConfirmButton
                      message={`Reset the authenticator for ${user.name ?? "this person"}?`}
                      className="cursor-pointer underline hover:text-orange"
                    >
                      Reset authenticator
                    </ConfirmButton>
                  </form>
                )}
              </div>
            ))}
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
