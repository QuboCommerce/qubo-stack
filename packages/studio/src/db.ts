import type { Audience } from "@qubo/blocks";
import { db } from "@qubo/db/client";

export { db };
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
/** Either the pool or an open transaction. */
export type Executor = typeof db | Tx;

/** Who is acting, on which site. Every service call is scoped by this. */
export type Scope = {
  siteId: string;
  userId?: string | null;
  /** `merchant` cannot change builder fields. Unset for scripts and jobs, which are not limited. */
  audience?: Audience;
};

/** The audience a user edits as: platform admins build sites, everyone else fills them in. */
export const audienceOfRole = (role: string | null | undefined): Audience => (role === "ADMIN" ? "builder" : "merchant");
