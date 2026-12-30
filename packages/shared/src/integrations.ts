import { z } from "zod";

/** Cookie banner categories. `necessary` never waits for a choice. */
export type ConsentCategory = "necessary" | "functional" | "analytics" | "marketing";

export type IntegrationDefinition = {
  /** Brand name, shown as is in every language. */
  label: string;
  /** Text fields, or lists of flat text rows: the settings form is built from this shape. */
  config: z.ZodObject;
  /** Whether it needs a key, stored sealed and never sent to a browser. */
  secret: boolean;
  /** What a visitor must agree to before their browser talks to `hosts`. */
  consent: ConsentCategory;
  /** Hosts it talks to, from the browser or the server; `*.` covers subdomains. */
  hosts: readonly string[];
};

const hostname = z
  .string()
  .trim()
  .toLowerCase()
  .transform((v) => v.replace(/^https?:\/\//, "").replace(/[/:].*$/, ""))
  .pipe(z.string().max(253).regex(/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/));

export const INTEGRATIONS = {
  google_places: {
    label: "Google Places",
    config: z.object({ placeId: z.string().trim().regex(/^[\w-]{10,300}$/) }),
    secret: true,
    // Called by the server only, so a visitor's browser never meets Google.
    consent: "necessary",
    hosts: ["places.googleapis.com"],
  },
  ga4: {
    label: "Google Analytics 4",
    config: z.object({
      ids: z
        .array(z.object({ hostname, id: z.string().trim().toUpperCase().regex(/^G-[A-Z0-9]{4,20}$/) }))
        .min(1)
        .max(20)
        .refine((rows) => new Set(rows.map((r) => r.hostname)).size === rows.length),
    }),
    secret: false,
    consent: "analytics",
    hosts: ["www.googletagmanager.com", "*.google-analytics.com", "*.analytics.google.com"],
  },
  salonized: {
    label: "Salonized",
    /** The `<account>` in `<account>.salonized.com`. */
    config: z.object({ account: z.string().trim().toLowerCase().regex(/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/) }),
    secret: false,
    consent: "functional",
    hosts: ["*.salonized.com"],
  },
} as const satisfies Record<string, IntegrationDefinition>;

export type IntegrationKind = keyof typeof INTEGRATIONS;
export type IntegrationConfig<K extends IntegrationKind> = z.output<(typeof INTEGRATIONS)[K]["config"]>;

export const INTEGRATION_KINDS = Object.keys(INTEGRATIONS) as IntegrationKind[];

export const isIntegrationKind = (v: unknown): v is IntegrationKind => typeof v === "string" && Object.hasOwn(INTEGRATIONS, v);

/** A text field, or a list of rows when it has `columns`. */
export type IntegrationField = { name: string; columns?: string[] };

export function integrationFields(kind: IntegrationKind): IntegrationField[] {
  return Object.entries<z.ZodType>(INTEGRATIONS[kind].config.shape).map(([name, schema]) =>
    schema instanceof z.ZodArray ? { name, columns: Object.keys((schema.element as z.ZodObject).shape) } : { name },
  );
}

/** Unvalidated config from a posted form: `<field>`, or `<field>.<column>` once per row. Blank rows are dropped. */
export function integrationInput(kind: IntegrationKind, form: FormData): Record<string, unknown> {
  const text = (v: FormDataEntryValue | null | undefined) => (typeof v === "string" ? v : "");
  return Object.fromEntries(
    integrationFields(kind).map(({ name, columns }) => {
      if (!columns) return [name, text(form.get(name))];
      const cells = columns.map((c) => form.getAll(`${name}.${c}`));
      const rows = Array.from({ length: Math.max(...cells.map((c) => c.length)) }, (_, i) => Object.fromEntries(columns.map((c, j) => [c, text(cells[j][i])])));
      return [name, rows.filter((r) => Object.values(r).some((v) => v.trim()))];
    }),
  );
}
