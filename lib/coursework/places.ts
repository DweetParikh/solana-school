/** The classes someone is, or was, a student of. Dropped places don't count. */
import { and, asc, desc, eq, ne } from "drizzle-orm";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";

export function studentPlaces(db: Db, userId: string) {
  return (
    db
      .select({
        cohortId: s.cohorts.id,
        name: s.cohorts.name,
        slug: s.cohorts.slug,
        season: s.cohorts.season,
        year: s.cohorts.year,
        cohortStatus: s.cohorts.status,
        threshold: s.cohorts.attendanceThreshold,
        status: s.cohortMembers.status,
      })
      .from(s.cohortMembers)
      .innerJoin(s.cohorts, eq(s.cohorts.id, s.cohortMembers.cohortId))
      .where(
        and(
          eq(s.cohortMembers.userId, userId),
          eq(s.cohortMembers.role, "student"),
          ne(s.cohortMembers.status, "dropped"),
        ),
      )
      // Current classes first ("active" is declared before "graduated"), newest first.
      .orderBy(asc(s.cohortMembers.status), desc(s.cohorts.year), asc(s.cohorts.name))
  );
}

export type StudentPlace = Awaited<ReturnType<typeof studentPlaces>>[number];

/** Alumni features open once any class has been graduated from (SPEC §3). */
export const graduatedPlaces = (places: StudentPlace[]) =>
  places.filter((place) => place.status === "graduated");

/** "Fall 2026" */
export const seasonLine = ({ season, year }: Pick<StudentPlace, "season" | "year">) =>
  `${season[0]!.toUpperCase()}${season.slice(1)} ${year}`;
