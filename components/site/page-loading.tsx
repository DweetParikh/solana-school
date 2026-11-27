/** Tall placeholder, so the footer doesn't jump while a page streams in. */
export function PageLoading() {
  return (
    <div className="wrap min-h-screen pt-20" role="status">
      <p className="font-mono text-xs tracking-[0.2em] text-muted uppercase">Loading…</p>
    </div>
  );
}
