import { audit } from "@/lib/admin/audit";
import { waitlistCsv } from "@/lib/admin/waitlist-export";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";

export async function GET() {
  const viewer = await requireStaff("mentor");
  const db = getDb();
  const csv = await waitlistCsv(db);
  // Exporting personal data is worth a record, even though nothing changes.
  await audit(db, { actorId: viewer.id, action: "waitlist.export", entityType: "waitlist" });
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="waitlist.csv"',
      "Cache-Control": "no-store",
    },
  });
}
