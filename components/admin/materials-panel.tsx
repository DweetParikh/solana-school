import {
  addMaterialAction,
  deleteMaterialAction,
  publishMaterialAction,
} from "@/app/staff/(admin)/sessions/material-actions";
import type { listMaterials } from "@/lib/coursework/materials";
import { ConfirmButton } from "./confirm-button";
import { buttonClass, cardClass, dangerButtonClass, inputClass, primaryButtonClass } from "./ui";

const kinds = { slides: "Slides", code: "Code", link: "Link", file: "File" };

export function MaterialsPanel({
  sessionId,
  materials,
  uploads,
}: {
  sessionId: string;
  materials: Awaited<ReturnType<typeof listMaterials>>;
  uploads: boolean;
}) {
  return (
    <section id="materials" className="mt-10 border-t border-border-subtle pt-5">
      <h2 className="text-xl font-bold">Materials</h2>
      <p className="mt-1 text-sm text-muted">
        Slides, code and links for students of this class. Only shown ones are visible to them.
      </p>

      <ul className="mt-4 space-y-2">
        {materials.map((material) => (
          <li
            key={material.id}
            className={`${cardClass} flex flex-wrap items-center justify-between gap-3`}
          >
            <span className="min-w-0">
              <b className="block break-words">{material.title}</b>
              <span className="block text-sm break-all text-muted">
                {kinds[material.kind]} · {material.isFile ? "uploaded file" : material.url}
                {!material.published && <span className="text-yellow"> · hidden</span>}
              </span>
            </span>
            <span className="flex flex-wrap gap-2">
              <form
                action={publishMaterialAction.bind(
                  null,
                  sessionId,
                  material.id,
                  !material.published,
                )}
              >
                <button type="submit" className={buttonClass}>
                  {material.published ? "Hide" : "Show"}
                  <span className="sr-only"> {material.title}</span>
                </button>
              </form>
              <form action={deleteMaterialAction.bind(null, sessionId, material.id)}>
                <ConfirmButton
                  message={`Delete “${material.title}”? This can't be undone.`}
                  className={dangerButtonClass}
                >
                  Delete<span className="sr-only"> {material.title}</span>
                </ConfirmButton>
              </form>
            </span>
          </li>
        ))}
        {materials.length === 0 && <li className="text-muted">Nothing added yet.</li>}
      </ul>

      <form action={addMaterialAction.bind(null, sessionId)} className="mt-6 space-y-3">
        <h3 className="font-bold">Add material</h3>
        <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
          <label className="text-sm font-bold">
            Type
            <select name="kind" defaultValue="slides" className={`${inputClass} mt-1`}>
              {Object.entries(kinds)
                .filter(([value]) => uploads || value !== "file")
                .map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
          <label className="text-sm font-bold">
            Title
            <input name="title" required maxLength={150} className={`${inputClass} mt-1`} />
          </label>
        </div>
        <label className="block text-sm font-bold">
          Link
          <input name="url" type="url" maxLength={500} className={`${inputClass} mt-1`} />
        </label>
        {uploads ? (
          <label className="block text-sm font-bold">
            Or upload a file (PDF, ZIP, PowerPoint, Word or image, up to 4 MB)
            <input type="file" name="file" className="mt-1 block text-sm text-muted" />
          </label>
        ) : (
          <p className="text-xs text-muted">
            File uploads need SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and a private
            &quot;materials&quot; bucket. See the README. Links work without them.
          </p>
        )}
        <label className="flex items-center gap-3 text-sm font-bold">
          <input
            type="checkbox"
            name="published"
            defaultChecked
            className="size-4 accent-(--color-green)"
          />
          Show to students now
        </label>
        <button type="submit" className={primaryButtonClass}>
          Add material
        </button>
      </form>
    </section>
  );
}
