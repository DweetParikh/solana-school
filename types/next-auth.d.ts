import "next-auth";

declare module "next-auth" {
  interface Session {
    /** How this session signed in, e.g. "github". */
    provider?: string;
  }
}
