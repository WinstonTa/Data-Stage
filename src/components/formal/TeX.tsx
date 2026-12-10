"use client";

import katex from "katex";
import "katex/dist/katex.min.css";
import { useMemo } from "react";
import { cn } from "@/lib/utils";

const cache = new Map<string, string>();

function render(math: string, display: boolean): string {
  const key = `${display ? "D" : "I"}${math}`;
  let html = cache.get(key);
  if (html === undefined) {
    html = katex.renderToString(math, {
      displayMode: display,
      throwOnError: false,
      strict: "ignore",
      // Only the changed-term marker; no links, styles or raw HTML.
      trust: (ctx) => ctx.command === "\\htmlClass",
    });
    if (cache.size > 2000) cache.clear();
    cache.set(key, html);
  }
  return html;
}

/** KaTeX math. Input comes from our Lean → LaTeX translator, not raw HTML. */
export function TeX({
  math,
  display = false,
  className,
}: {
  math: string;
  display?: boolean;
  className?: string;
}) {
  const html = useMemo(() => render(math, display), [math, display]);
  return (
    <span
      className={cn(display ? "block overflow-x-auto py-1" : "", className)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
