import { defineBlock, f, nodeRoot } from "../../core";
import { ChatWidget } from "../chat";

const text = (label: string, value: string, multiline = false) => f.text({ label, default: value, inline: false, multiline });

/**
 * Floating live chat for the whole page. Put it in the footer layout to have it
 * on every page. Messages land in the admin inbox; staff replies come back live.
 */
export const ChatLauncher = defineBlock({
  name: "ChatLauncher",
  label: "Live chat",
  description: "Floating chat button. Visitors' messages land in the inbox and staff replies appear live. Add it to the footer to show it site-wide.",
  category: "leads",
  icon: "message-circle",
  requires: ["leads"],
  keywords: ["chat", "live chat", "support", "messenger", "help", "contact"],
  fields: {
    title: text("Panel title", "Chat with us"),
    status: text("Line under the title", ""),
    greeting: text("Greeting", "Hi! How can we help? We usually reply within a few hours.", true),
    suggestions: f.list({ text: text("Question", "") }, { label: "Suggested questions", summary: "text", itemLabel: "Question", max: 8, default: [], description: "Shown until the first message. A tap sends the question." }),
    launcher: text("Button label (screen readers, wide screens)", "Chat with us"),
    position: f.select(["right", "left"], { label: "Position", default: "right", group: "style" }),
    askContact: f.select(
      [
        { label: "Ask for name and e-mail (optional)", value: "optional" },
        { label: "Require an e-mail address", value: "required" },
        { label: "Don't ask", value: "off" },
      ],
      { label: "Contact details", default: "optional" },
    ),
    allowFiles: f.toggle({ label: "Visitors can send files (images, PDF; kept 30 days)", default: true }),
    assistant: f.toggle({ label: "Let the AI assistant answer when it is on for this site (Settings, Assistant)", default: true }),
    labels: f.group(
      {
        placeholder: text("Message field", "Type your message…"),
        send: text("Send button", "Send"),
        name: text("Name field", "Your name"),
        email: text("E-mail field", "E-mail"),
        contactHint: text("Contact hint", "Leave your e-mail and we'll also reply there if you've left.", true),
        error: text("Send error", "Your message wasn't sent. Please try again."),
        close: text("Close button (screen readers)", "Close chat"),
        attach: text("Attach button (screen readers)", "Attach files"),
        remove: text("Remove file (screen readers)", "Remove"),
        expired: text("Expired file", "No longer available"),
        aiTag: text("Label on AI messages", "AI assistant"),
        person: text("Ask for a person", "Talk to a person"),
        waiting: text("Waiting for a person", "We've asked the team to join. You can keep writing here.", true),
        aiNote: text("AI note (used when the assistant has no disclaimer)", "Answers come from an AI and can be wrong. Your messages are kept so our team can help you.", true),
      },
      { label: "Labels", collapsed: true },
    ),
  },
  render: (p, ctx) => {
    const siteId = ctx.metadata.site?.id;
    const assistant = p.assistant === false ? undefined : ctx.metadata.assistant;
    const editing = ctx.isEditing || !siteId;
    return (
      <ChatWidget
        root={nodeRoot(ctx)}
        siteId={siteId ?? "preview"}
        preview={editing}
        position={p.position}
        askContact={p.askContact}
        allowFiles={p.allowFiles}
        assistant={assistant && { ...assistant, locale: ctx.metadata.site?.locale }}
        suggestions={p.suggestions.map((s) => s.text.trim()).filter(Boolean)}
        labels={{ ...p.labels, title: p.title, status: p.status, greeting: p.greeting, launcher: p.launcher }}
      />
    );
  },
});

export const chatBlocks = [ChatLauncher];
