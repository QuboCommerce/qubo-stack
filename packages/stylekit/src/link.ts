import { z } from "zod";

/** A link as blocks and the theme store it. Resolved to an address by `resolveLink` in `@qubo/blocks`. */
export const linkKinds = ["url", "page", "product", "collection", "anchor", "email", "phone", "whatsapp", "maps", "action"] as const;
export type LinkKind = (typeof linkKinds)[number];
/** What an `action` link does on the page. Handlers live in `runtime/actions.ts`; a trigger nobody handles hides itself. */
export const linkActions = ["share", "copy", "scroll-top", "back", "open-chat", "install-app", "open-consent"] as const;
export type LinkAction = (typeof linkActions)[number];

export const LinkSchema = z
  .object({
    kind: z.enum(linkKinds),
    value: z.string().describe(`Path or URL, slug, anchor, e-mail, phone number (whatsapp: with country code), address for maps, or one of these for action: ${linkActions.join(", ")}`),
    arg: z.string().optional().describe("whatsapp: message to prefill. copy: text to copy. share: address to share, the page itself when empty."),
    newTab: z.boolean().optional(),
  })
  .refine((l) => l.kind !== "action" || !l.value || (linkActions as readonly string[]).includes(l.value), { path: ["value"], message: "Unknown action" });
