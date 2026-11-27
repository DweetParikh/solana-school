import { env } from "@/lib/env";

/** Every link into the staff area goes through this, so STAFF_PATH can change. */
export const staffHref = (path = "") => `${env.STAFF_PATH}${path}`;
