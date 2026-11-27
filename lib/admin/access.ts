/** Where someone stands on the way into the staff area. Pure, so every branch is tested. */
import { hasRole, type Viewer } from "../auth/roles";
import type { StaffProof } from "./crypto";

export type StaffState =
  | "signed_out"
  | "not_authorized"
  /** Staff, but this session began with X or a wallet. */
  | "wrong_provider"
  | "needs_enrolment"
  | "needs_code"
  | "ready";

export function staffState({
  viewer,
  provider,
  factor,
  proof,
}: {
  viewer: Viewer | null;
  /** How this session signed in. */
  provider: string | undefined;
  factor: { id: string; confirmedAt: Date | null } | undefined;
  proof: StaffProof | null;
}): StaffState {
  if (!viewer) return "signed_out";
  // `staffRole` is only set when the allowlist AND users.staff_role agree.
  if (!viewer.staffRole) return "not_authorized";
  if (provider !== "github" && provider !== "google") return "wrong_provider";
  if (!factor?.confirmedAt) return "needs_enrolment";
  // The proof must be for this user and their current authenticator.
  return proof?.userId === viewer.id && proof.factorId === factor.id ? "ready" : "needs_code";
}

export type StaffRole = "ta" | "mentor";

/** Mentors can do everything TAs can; TAs can't do mentor things. */
export function staffCan(viewer: Viewer, role: StaffRole) {
  return hasRole(viewer, role, { secondFactor: true });
}
