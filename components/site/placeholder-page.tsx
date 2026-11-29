/** Stands in for a policy page until the real text is written. */
export function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="wrap max-w-2xl! pt-14">
      <h1 className="text-4xl font-bold">{title}</h1>
      <p className="mt-4 text-lg text-muted">This page hasn&apos;t been published yet.</p>
    </div>
  );
}
