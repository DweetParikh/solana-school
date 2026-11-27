import { AdminShell } from "@/components/admin/shell";
import { cardClass, inputClass, primaryButtonClass } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import { listStaffLinks } from "@/lib/office-hours";
import { saveCalLinkAction } from "./actions";

export default async function Page({ searchParams }: PageProps<"/staff/office-hours">) {
  const viewer = await requireStaff("ta");
  const staff = (await listStaffLinks(getDb())).filter(
    (person) => viewer.staffRole === "mentor" || person.userId === viewer.id,
  );
  const { done, error } = await searchParams;

  return (
    <AdminShell
      viewer={viewer}
      path="/office-hours"
      title="Office hours"
      intro="Students see everyone who has a Cal.com link. Leave a link empty to hide that person."
    >
      {done === "saved" && (
        <p role="status" className="mb-4 rounded-lg border border-green p-3 text-green">
          Saved.
        </p>
      )}
      {typeof error === "string" && (
        <p role="alert" className="mb-4 rounded-lg border border-orange p-3 text-orange">
          {error}
        </p>
      )}
      <ul className="space-y-3">
        {staff.map((person) => (
          <li key={person.userId} className={cardClass}>
            <form
              action={saveCalLinkAction.bind(null, person.userId)}
              className="flex flex-wrap items-end gap-3"
            >
              <label className="min-w-0 flex-1 text-sm font-bold">
                {person.name} ({person.role}){person.userId === viewer.id && " — you"}
                <input
                  name="calLink"
                  defaultValue={person.calLink ? `https://cal.com/${person.calLink}` : ""}
                  placeholder="https://cal.com/your-name/30min"
                  maxLength={300}
                  className={`${inputClass} mt-1`}
                />
              </label>
              <button type="submit" className={primaryButtonClass}>
                Save<span className="sr-only"> link for {person.name}</span>
              </button>
            </form>
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
