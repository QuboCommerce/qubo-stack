"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Bell, ExternalLink, Lock, Search } from "lucide-react";
import { Kbd } from "@/components/ui/kbd";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CommandMenu } from "./command-menu";
import { QuboMark } from "./qubo-mark";
import { SidebarNav } from "./sidebar-nav";
import { SiteSwitcher } from "./site-switcher";
import type { ShellAccess, ShellCounts, ShellOrg, ShellSite, ShellUser } from "./types";
import { UserMenu } from "./user-menu";
import { TabBar } from "./tab-bar";
import { AppRuntime } from "./app-install";
import { PresenceStack } from "@/components/presence";

/**
 * Responsive shell:
 *  - < md   : top bar + bottom tab bar (More opens the full navigation sheet), icon-only search;
 *             insets come from --qb-top / --qb-tabbar (globals.css) so it sits edge to edge when installed
 *  - md–lg  : 64px icon rail with tooltips
 *  - lg+    : full 240px sidebar; 3xl widens it; page content adapts via container queries
 */
export function AdminFrame({ site, sites, orgs, access, user, counts, children }: {
  site: ShellSite;
  sites: ShellSite[];
  orgs: ShellOrg[];
  access: ShellAccess;
  user: ShellUser;
  counts: ShellCounts;
  children: React.ReactNode;
}) {
  const t = useTranslations("shell");
  const [navOpen, setNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <TooltipProvider delayDuration={200}>
      <div className="min-h-dvh bg-sidebar">
        <header className="qb-chrome fixed inset-x-0 top-0 z-40 flex h-(--qb-top) items-center pt-[env(safe-area-inset-top)] gap-1 bg-topbar px-2 text-topbar-foreground xs:gap-2 sm:px-3 lg:px-4">
          <Link href={`/${site.slug}`} className="flex shrink-0 items-center gap-2 rounded-lg px-1 lg:w-[13.5rem] 3xl:w-[15rem]" aria-label={t("quboHome")}>
            <QuboMark className="size-7" />
            <span className="hidden text-[15px] font-semibold tracking-tight lg:inline">Qubo</span>
          </Link>
          <span className="hidden h-5 w-px bg-topbar-muted md:block lg:hidden" />
          <div className="min-w-0 shrink">
            <SiteSwitcher site={site} sites={sites} orgs={orgs} access={access} />
          </div>

          <div className="mx-auto hidden w-full max-w-md flex-1 justify-center px-2 md:flex xl:max-w-xl 3xl:max-w-2xl">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-9 w-full items-center gap-2 rounded-lg border border-white/10 bg-topbar-muted px-3 text-[13px] text-topbar-foreground/60 transition-colors hover:border-white/20 hover:text-topbar-foreground/80"
            >
              <Search className="size-4" />
              <span className="flex-1 text-left">{t("search")}</span>
              <Kbd className="border-white/10 bg-white/10 text-topbar-foreground/70">⌘K</Kbd>
            </button>
          </div>

          <div className="ml-auto flex items-center gap-0.5 md:ml-0">
            <button type="button" onClick={() => setSearchOpen(true)} className="grid size-9 place-items-center rounded-lg hover:bg-topbar-muted md:hidden" aria-label={t("search")}>
              <Search className="size-[18px]" />
            </button>
            {site.url && (
              <a
                href={site.url}
                target="_blank"
                rel="noreferrer"
                className="hidden size-9 place-items-center rounded-lg hover:bg-topbar-muted sm:grid"
                aria-label={t("viewLiveSite")}
              >
                <ExternalLink className="size-[18px]" />
              </a>
            )}
            <button type="button" className="relative grid size-9 place-items-center rounded-lg hover:bg-topbar-muted" aria-label={t("notifications")}>
              <Bell className="size-[18px]" />
              {counts.inbox > 0 && <span className="absolute right-2 top-2 size-2 rounded-full bg-brand-hot ring-2 ring-topbar" />}
            </button>
            <PresenceStack className="hidden xs:flex" />
            <UserMenu user={user} />
          </div>
        </header>

        <aside className="fixed bottom-0 left-0 top-(--qb-top) z-30 hidden w-16 bg-sidebar md:block lg:w-60 3xl:w-64">
          <div className="h-full lg:hidden">
            <SidebarNav site={site} counts={counts} mode="rail" />
          </div>
          <div className="hidden h-full lg:block">
            <SidebarNav site={site} counts={counts} mode="full" />
          </div>
        </aside>

        <Sheet open={navOpen} onOpenChange={setNavOpen}>
          <SheetContent side="left" className="w-[18rem] max-w-[85vw] gap-0 border-0 bg-sidebar p-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
            <SheetTitle className="flex h-14 items-center gap-2 px-4 text-[15px]">
              <QuboMark className="size-7" /> Qubo
            </SheetTitle>
            <div className="min-h-0 flex-1">
              <SidebarNav site={site} counts={counts} mode="full" onNavigate={() => setNavOpen(false)} />
            </div>
          </SheetContent>
        </Sheet>

        <main className="min-h-dvh pt-(--qb-top) pb-(--qb-tabbar) md:pl-16 lg:pl-60 3xl:pl-64">
          <div className="@container min-h-[calc(100dvh-var(--qb-top)-var(--qb-tabbar))] bg-background md:rounded-tl-2xl md:border-l md:border-t md:border-sidebar-border">
            {site.locked && (
              <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b bg-muted/60 px-4 py-2.5 text-[13px] md:rounded-tl-2xl md:px-6">
                <Lock className="size-3.5 shrink-0" />
                <p className="min-w-0 flex-1">{t("readOnly.banner", { site: site.name })}</p>
                <Link href={`/locked?site=${encodeURIComponent(site.slug)}`} className="font-medium underline underline-offset-4">{t("readOnly.details")}</Link>
              </div>
            )}
            {children}
          </div>
        </main>

        <TabBar site={site} counts={counts} moreOpen={navOpen} onMore={() => setNavOpen(true)} />
        <AppRuntime />

        <CommandMenu open={searchOpen} onOpenChange={setSearchOpen} site={site} sites={sites} />
      </div>
    </TooltipProvider>
  );
}
