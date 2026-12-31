import type { ReactNode } from "react";
import { getStorefront, hostFromParam } from "@/lib/site";

export const metadata = { robots: { index: false, follow: false } };

/** Root layout of the in-venue screens: nothing of the website around them. */
export default async function ScreenLayout({ children, params }: { children: ReactNode; params: Promise<{ site: string }> }) {
  const sf = await getStorefront(hostFromParam((await params).site));
  return (
    <html lang={sf?.locale ?? "en"} style={{ height: "100%", overflow: "hidden" }}>
      <body style={{ margin: 0, height: "100%", overflow: "hidden" }}>{children}</body>
    </html>
  );
}
