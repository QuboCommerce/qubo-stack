import { textOf } from "./core";

/** Structured data for search engines. "<" is escaped so no value can close the script element. */
export function JsonLd({ data }: { data: object | object[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

/** schema.org FAQPage of a list of questions. */
export const faqPage = (items: { question: unknown; answer: unknown }[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: items.map((it) => ({
    "@type": "Question",
    name: textOf(it.question),
    acceptedAnswer: { "@type": "Answer", text: textOf(it.answer) },
  })),
});
