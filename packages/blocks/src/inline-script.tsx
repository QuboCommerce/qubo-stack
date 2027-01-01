"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

const noChange = () => () => {};
const useIsomorphicLayoutEffect = typeof window === "undefined" ? () => {} : useLayoutEffect;

/**
 * A script that runs where it stands, before first paint. Browsers ignore a script React creates
 * itself, which happens when Next answers a not-found page with an empty shell and draws the page
 * in the browser. There it runs from a script element of its own, in the same parent.
 */
export function InlineScript({ code }: { code: string }) {
  const fromServer = useSyncExternalStore(noChange, () => false, () => true);
  const [ran] = useState(fromServer);
  const ref = useRef<HTMLScriptElement>(null);
  const done = useRef(ran);
  useIsomorphicLayoutEffect(() => {
    if (done.current || !ref.current) return;
    done.current = true;
    const script = document.createElement("script");
    script.textContent = code;
    ref.current.after(script);
    script.remove();
  }, [code]);
  return <script ref={ref} type={ran ? undefined : "text/plain"} dangerouslySetInnerHTML={{ __html: code }} />;
}
