import { createRegistry } from "../core";
import { accordionBlocks } from "./accordion";
import { actionBlocks } from "./actions";
import { calloutBlocks } from "./callout";
import { clusterBlocks } from "./cluster";
import { elementBlocks } from "./elements";
import { layoutBlocks } from "./layout";
import { nudgeBlocks } from "./nudge";
import { tableBlocks } from "./table";
import { tabsBlocks } from "./tabs";
import { composableSections } from "./sections/composable";
import { listSections } from "./sections/lists";
import { dataSections, formSections, siteSections } from "./sections/more";
import { blogSections } from "./sections/blog";
import { reviewSections } from "./sections/reviews";
import { bookingSections } from "./sections/booking";
import { siteChromeSections } from "./sections/site";
import { commerceSections } from "./sections/commerce";
import { accountSections } from "./sections/account";
import { chatBlocks } from "./sections/chat";
import { ChapterMasthead, chapterSections } from "./kits/chapters";

export * from "./elements";
export * from "./accordion";
export * from "./actions";
export * from "./callout";
export * from "./cluster";
export * from "./consent";
export * from "./install";
export * from "./layout";
export * from "./nudge";
export * from "./table";
export * from "./tabs";
export * from "./sections/composable";
export * from "./sections/lists";
export * from "./sections/more";
export * from "./sections/blog";
export * from "./sections/reviews";
export * from "./review-list";
export * from "./booking";
export * from "./sections/booking";
export * from "./sections/site";
export * from "./sections/commerce";
export * from "./sections/account";
export * from "./sections/chat";
export { useCart, CartCount, ClearCart, type CartLine } from "./cart";
export { header, headerFields, SectionHeader, type HeaderValue } from "./sections/header";
export { iconNames, iconSet, IconGlyph } from "./icons";
export { blockCss } from "./styles";
export * from "./kits/chapters";
export { kitCss, sectionKits, themeHasKit, type SectionKit } from "./kits";

/** Every block in the universal library, in drawer order. */
export const library = [
  ...composableSections,
  ...listSections,
  ...reviewSections,
  ...bookingSections,
  ...formSections,
  ...siteChromeSections,
  ...siteSections,
  ...dataSections,
  ...blogSections,
  ...commerceSections,
  ...accountSections,
  ...chatBlocks,
  ChapterMasthead,
  ...chapterSections,
  ...layoutBlocks,
  ...tabsBlocks,
  ...elementBlocks,
  ...accordionBlocks,
  ...tableBlocks,
  ...calloutBlocks,
  ...clusterBlocks,
  ...actionBlocks,
  ...nudgeBlocks,
];

export const registry = createRegistry(library);
export { documentFontUses, DocumentFonts } from "./type";
