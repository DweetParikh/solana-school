import { z } from "zod";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { AdminShell } from "@/components/admin/shell";
import { buttonClass, cardClass, inputClass, primaryButtonClass } from "@/components/admin/ui";
import { EmptyState } from "@/components/brand/empty-state";
import { cohortOptions } from "@/lib/admin/resource";
import { requireStaff } from "@/lib/auth/require-staff";
import { classProgress } from "@/lib/coursework/progress";
import { getDb } from "@/lib/db/client";
import { setGraduatedAction } from "./actions";

const notices: Record<string, string> = {
  graduated: "Marked as graduated. Their alumni pages are now open to them.",
  undone: "Graduation undone.",
};

export default async function Page({ searchParams }: PageProps<"/staff/students">) {
  const viewer = await requireStaff("ta");
  const params = await searchParams;
  const db = getDb();
  const cohorts = await cohortOptions(db);
  const cohortId = z.uuid().safeParse(params.class).data;
  const data = cohortId ? await classProgress(db, cohortId) : null;
  const notice = typeof params.done === "string" ? notices[params.done] : undefined;
  const mentor = viewer.staffRole === "mentor";

  return (
    <AdminShell
      viewer={viewer}
      path="/students"
      title="Students"
      intro="Where each student stands against the certificate requirements."
    >
      {notice && (
        <p role="status" className="mb-4 rounded-lg border border-green p-3 text-green">
          {notice}
        </p>
      )}
      {typeof params.error === "string" && (
        <p role="alert" className="mb-4 rounded-lg border border-orange p-3 text-orange">
          {params.error}
        </p>
      )}
      <form className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-bold">
          Class
          <select name="class" defaultValue={cohortId ?? ""} className={`${inputClass} mt-1`}>
            <option value="">Choose…</option>
            {cohorts.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={buttonClass}>
          Show
        </button>
      </form>

      {data && data.students.length === 0 && (
        <div className="mt-5">
          <EmptyState title="No students yet" />
        </div>
      )}
      {data && data.students.length > 0 && (
        <ul className="mt-5 space-y-3">
          {data.students.map((student) => {
            const name = student.name || "Unnamed";
            const graduated = student.status === "graduated";
            const missing = student.progress.items.filter((item) => !item.done);
            return (
              <li key={student.userId} className={cardClass}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-bold">
                    {name}
                    {graduated && <span className="text-green"> · Graduated</span>}
                    {!graduated && student.progress.eligible && (
                      <span className="text-green"> · Meets every requirement</span>
                    )}
                  </h2>
                  {mentor && (
                    <form
                      action={setGraduatedAction.bind(
                        null,
                        data.cohort.id,
                        student.userId,
                        !graduated,
                      )}
                    >
                      <ConfirmButton
                        message={
                          graduated
                            ? `Undo graduation for ${name}?`
                            : missing.length > 0
                              ? `${name} doesn't meet: ${missing.map((m) => m.label).join("; ")}. Graduate anyway?`
                              : `Graduate ${name}?`
                        }
                        className={graduated ? buttonClass : primaryButtonClass}
                      >
                        {graduated ? "Undo graduation" : "Graduate"}
                        <span className="sr-only"> {name}</span>
                      </ConfirmButton>
                    </form>
                  )}
                </div>
                <ul className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
                  {student.progress.items.map((item) => (
                    <li key={item.key}>
                      <span aria-hidden="true" className={item.done ? "text-green" : "text-orange"}>
                        {item.done ? "✓" : "✗"}
                      </span>
                      <span className="sr-only">{item.done ? "Met:" : "Not met:"}</span>{" "}
                      {item.label} <span className="text-muted">({item.detail})</span>
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
    </AdminShell>
  );
}
