import type { FormValues } from "@/lib/admin/fields";

export type MemberFormState = {
  message?: string;
  errors?: Record<string, string>;
  /** Sent back after a refusal, so nothing typed is lost. */
  values?: FormValues;
  attempt?: number;
};
