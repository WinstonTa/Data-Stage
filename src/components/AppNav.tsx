"use client";

import {
  Building2,
  ChartBarBig,
  ChevronDown,
  Code2,
  Mountain,
  Sigma,
  Waypoints,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

interface NavLink {
  href: string;
  label: string;
  icon: typeof Sigma;
  experimental?: boolean;
}

const LINKS: NavLink[] = [
  { href: "/", label: "Bar race", icon: ChartBarBig },
  { href: "/graph", label: "Friend graph", icon: Waypoints },
  { href: "/city", label: "City 3D", icon: Building2, experimental: true },
  {
    href: "/erosion",
    label: "Code terrain",
    icon: Mountain,
    experimental: true,
  },
];

/** Behind the "More" dropdown, to keep the bar short. */
const MORE: NavLink[] = [
  {
    href: "/formal-lab",
    label: "Math Proof Studio",
    icon: Sigma,
    experimental: true,
  },
  {
    href: "/formal-lab/code",
    label: "Code Spec Playground",
    icon: Code2,
    experimental: true,
  },
];

const tabClass = (current: boolean) =>
  cn(
    "text-muted-foreground flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors",
    current
      ? "bg-background text-foreground shadow-sm"
      : "hover:text-foreground",
  );

function Beta() {
  return (
    <span className="rounded bg-amber-500/15 px-1 text-[10px] font-semibold tracking-wide text-amber-600 uppercase dark:text-amber-400">
      Beta
    </span>
  );
}

/** Switch between the workspaces; the Formal Lab studios sit under "More". */
export function AppNav() {
  const pathname = usePathname().replace(/(.)\/$/, "$1");
  const active = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);
  const inMore = MORE.some((l) => l.href === pathname);

  // The menu portals to <body>, outside any `dark` wrapper: copy the theme
  // of wherever the nav sits when it opens.
  const trigger = useRef<HTMLButtonElement>(null);
  const [dark, setDark] = useState(false);

  return (
    <nav className="bg-muted inline-flex rounded-lg p-1 text-sm">
      {LINKS.map(({ href, label, icon: Icon, experimental }) => (
        <Link
          key={href}
          href={href}
          aria-current={active(href) ? "page" : undefined}
          className={tabClass(active(href))}
        >
          <Icon className="size-4" />
          {label}
          {experimental ? <Beta /> : null}
        </Link>
      ))}
      <DropdownMenu
        onOpenChange={(open) => {
          if (open) setDark(!!trigger.current?.closest(".dark"));
        }}
      >
        <DropdownMenuTrigger
          ref={trigger}
          className={cn(
            tabClass(inMore),
            "focus-visible:ring-ring outline-none focus-visible:ring-2",
          )}
        >
          More
          <ChevronDown className="size-3.5 opacity-70" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className={cn("w-auto min-w-60", dark && "dark")}
        >
          {MORE.map(({ href, label, icon: Icon, experimental }) => (
            <DropdownMenuItem key={href} asChild>
              <Link
                href={href}
                aria-current={href === pathname ? "page" : undefined}
                className={cn(href === pathname && "bg-accent")}
              >
                <Icon className="size-4" />
                {label}
                {experimental ? (
                  <span className="ml-auto pl-3">
                    <Beta />
                  </span>
                ) : null}
              </Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}
