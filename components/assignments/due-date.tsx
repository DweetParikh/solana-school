import { LocalTime } from "@/components/brand/local-time";

export function DueDate({ dueAt, now }: { dueAt: Date | null; now: Date }) {
  if (!dueAt) return <>No due date</>;
  return (
    <>
      {dueAt < now ? "Was due " : "Due "}
      <LocalTime iso={dueAt.toISOString()} />
    </>
  );
}
