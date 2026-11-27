const labels = {
  success: ["CI passed", "text-green"],
  failure: ["CI failed", "text-orange"],
  pending: ["CI running", "text-yellow"],
  none: ["No CI results", "text-muted"],
} as const;

export function CiLabel({ ci }: { ci: keyof typeof labels }) {
  const [label, tone] = labels[ci];
  return <span className={tone}>{label}</span>;
}
