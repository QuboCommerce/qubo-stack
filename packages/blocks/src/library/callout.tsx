import { defineBlock, f, nodeRoot, withRichtextLinks } from "../core";
import { documentWords } from "./document-words";
import { IconGlyph } from "./icons";
import { Richtext } from "./shared";

const toneIcons = { info: "info", note: "file-text", warning: "triangle-alert" } as const;

export const Callout = defineBlock({
  name: "Callout",
  label: "Callout",
  description: "Boxed remark that stands out from the text around it: information, a note or a warning.",
  category: "elements",
  icon: "info",
  keywords: ["note", "warning", "info", "notice", "alert", "tip"],
  fields: {
    body: f.richtext({ label: "Text", default: "<p>Something the reader should not miss.</p>" }),
    tone: f.select([{ value: "info", label: "Information" }, { value: "note", label: "Note" }, { value: "warning", label: "Warning" }], { label: "Tone", default: "info", group: "style" }),
    showIcon: f.toggle({ label: "Show an icon", default: true, group: "style" }),
    icon: f.icon({ label: "Icon (the tone's when empty)", group: "style" }),
  },
  render: ({ body, tone, showIcon, icon }, ctx) => (
    <div {...nodeRoot(ctx)} className="qb-callout" data-tone={tone} role="note" aria-label={documentWords(ctx.metadata)[tone]}>
      {showIcon ? <IconGlyph name={icon || toneIcons[tone]} size="1.35em" className="qb-callout-icon" /> : null}
      <Richtext value={ctx.isEditing ? body : withRichtextLinks(body, ctx.metadata)} />
    </div>
  ),
});

export const calloutBlocks = [Callout];
