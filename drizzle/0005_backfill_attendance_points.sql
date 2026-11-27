-- Attendance recorded before points existed earns the same 5 points. Safe to repeat.
INSERT INTO "points_ledger" ("user_id", "cohort_id", "amount", "reason", "ref_type", "ref_id")
SELECT "attendance"."user_id", "class_sessions"."cohort_id", 5, 'Attended a live session', 'attendance', "attendance"."session_id"
FROM "attendance"
INNER JOIN "class_sessions" ON "class_sessions"."id" = "attendance"."session_id"
WHERE "attendance"."status" = 'present'
ON CONFLICT ("user_id", "ref_type", "ref_id") DO NOTHING;
