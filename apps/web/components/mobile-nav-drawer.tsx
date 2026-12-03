"use client";

import type { QueryGlobalSeoSettingsResult } from "@redshirt-sports/sanity/types";
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
} from "@redshirt-sports/ui/components/drawer";
import { Input } from "@redshirt-sports/ui/components/input";
import { ChevronDown, Search } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useCallback } from "react";

import { columnLinks } from "@/components/chrome/link-column-panel";
import { rankingsMenuSports } from "@/components/chrome/rankings-menu-panel";
import { sportMenuLabel } from "@/components/chrome/sport-mega-panel";
import { Logo } from "@/components/logo";
import type { NavbarItem, NavbarItems } from "@/components/navbar";
import { pollLatestPath } from "@/lib/rankings/poll-paths";
import {
  navPollLabel,
  sportHubPath,
  sportNavLabel,
  sportRankingsIndexPath,
} from "@/lib/sport-nav";

const mobileLinkClass = "rounded-md px-2 py-2 text-sm hover:bg-accent";

function MobileSection({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <details className="group py-1" open>
      <summary className="flex cursor-pointer list-none items-center justify-between rounded-md px-2 py-2.5 font-display text-base font-bold uppercase tracking-wide hover:bg-accent [&::-webkit-details-marker]:hidden">
        {label}
        <ChevronDown
          className="size-4 opacity-60 transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="grid grid-cols-2 gap-1 pb-2 pl-2">{children}</div>
    </details>
  );
}

function MobileNavItem({
  item,
  onNavigate,
}: {
  item: NavbarItem;
  onNavigate: () => void;
}) {
  switch (item._type) {
    case "navSportMenu": {
      const { sport } = item;
      const label = sportMenuLabel(item);
      return (
        <MobileSection label={label}>
          <Link
            href={sportHubPath(sport.slug)}
            className={mobileLinkClass}
            prefetch={false}
            onClick={onNavigate}
          >
            All {label} news
          </Link>
          {(sport.polls ?? []).length > 0 ? (
            <Link
              href={sportRankingsIndexPath(sport.slug)}
              className={mobileLinkClass}
              prefetch={false}
              onClick={onNavigate}
            >
              Rankings
            </Link>
          ) : null}
          {(item.divisions ?? []).map((division) =>
            division.slug ? (
              <Link
                key={division._id}
                href={`/college/${sport.slug}/news/${division.slug}`}
                className={mobileLinkClass}
                prefetch={false}
                onClick={onNavigate}
              >
                {division.name} news
              </Link>
            ) : null,
          )}
        </MobileSection>
      );
    }
    case "navRankingsMenu": {
      const sports = rankingsMenuSports(item);
      if (sports.length === 0) return null;
      return (
        <MobileSection label={item.label}>
          {sports.flatMap((sport) => [
            ...sport.polls.map((poll) => (
              <Link
                key={`${sport._id}-${poll._key}`}
                href={pollLatestPath(sport.slug, poll.slug)}
                className={mobileLinkClass}
                prefetch={false}
                onClick={onNavigate}
              >
                {sports.length > 1
                  ? `${sportNavLabel(sport.slug, sport.name)} ${navPollLabel(poll)}`
                  : navPollLabel(poll)}{" "}
                Top 25
              </Link>
            )),
            ...sport.links.map((link) => (
              <Link
                key={`${sport._id}-${link._key}`}
                href={link.href}
                className={mobileLinkClass}
                prefetch={false}
                onClick={onNavigate}
                {...(link.openInNewTab
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
              >
                {link.name}
              </Link>
            )),
          ])}
        </MobileSection>
      );
    }
    case "navbarColumn": {
      const links = columnLinks(item);
      if (links.length === 0) return null;
      return (
        <MobileSection label={item.title ?? ""}>
          {links.map((link) => (
            <Link
              key={link._key}
              href={link.href}
              className={mobileLinkClass}
              prefetch={false}
              onClick={onNavigate}
              {...(link.openInNewTab
                ? { target: "_blank", rel: "noopener noreferrer" }
                : {})}
            >
              {link.name}
            </Link>
          ))}
        </MobileSection>
      );
    }
    case "navbarLink":
      return item.href ? (
        <Link
          href={item.href}
          className="flex items-center justify-between rounded-md px-2 py-2.5 font-display text-base font-bold uppercase tracking-wide hover:bg-accent"
          prefetch={false}
          onClick={onNavigate}
          {...(item.openInNewTab
            ? { target: "_blank", rel: "noopener noreferrer" }
            : {})}
        >
          {item.name}
        </Link>
      ) : null;
  }
}

/**
 * The mobile site menu. Its own chunk: the drawer (sheet, modal, pointer and
 * scroll-snap code) is only needed once someone opens the menu, so
 * `NavbarClient` loads it on first open and prefetches it when the menu button
 * is hovered, focused or pressed.
 */
export default function MobileNavDrawer({
  items,
  brand,
  settingsData,
  menuOpen,
  setMenuOpen,
}: {
  items: NavbarItems;
  brand: string;
  settingsData: QueryGlobalSeoSettingsResult;
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
}) {
  const close = useCallback(() => setMenuOpen(false), [setMenuOpen]);

  return (
    <Drawer side="left" open={menuOpen} onOpenChange={setMenuOpen}>
      <DrawerContent
        className="flex w-[85%] max-w-sm flex-col gap-2 overflow-y-auto p-5"
        aria-label="Site menu"
      >
        <DrawerTitle className="sr-only">Site menu</DrawerTitle>
        <div className="flex items-center justify-between">
          <Logo
            alt={brand}
            image={settingsData?.logo}
            footerLogo={settingsData?.footerLogo}
            footerLogoDarkMode={settingsData?.footerLogoDarkMode}
            priority
          />
        </div>
        <label className="sr-only" htmlFor="sheet-search">
          Search Redshirt Sports
        </label>
        <div className="relative mt-3">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            id="sheet-search"
            type="search"
            placeholder="Search Redshirt Sports"
            className="pl-8"
          />
        </div>
        <nav aria-label="Site" className="divide-y">
          {items.map((item) => (
            <MobileNavItem key={item._key} item={item} onNavigate={close} />
          ))}
        </nav>
      </DrawerContent>
    </Drawer>
  );
}
