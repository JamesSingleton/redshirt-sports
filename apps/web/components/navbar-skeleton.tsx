import { cn } from "@redshirt-sports/ui/lib/utils";

import { headerBreakpoints } from "@/components/navbar-client";

const block = "bg-muted animate-pulse rounded-md";

/** Same boxes, at the same breakpoints, as the header it stands in for. */
export function NavbarSkeleton() {
  return (
    <header className="sticky top-0 z-30 border-b bg-background/95">
      <div className="mx-auto flex h-14 max-w-site items-center gap-3 px-4 lg:h-16 lg:px-6">
        <div
          className={cn(block, "-ml-1 size-9", headerBreakpoints.menuButton)}
        />
        <div className="bg-muted h-6 w-[145px] animate-pulse rounded lg:h-7 lg:w-[169px]" />
        <div className={cn("ml-4 flex-1", headerBreakpoints.desktopNav)}>
          <div className={cn(block, "h-9 w-64")} />
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <div
            className={cn(
              block,
              "h-9 w-60 xl:w-44 2xl:w-60",
              headerBreakpoints.searchField,
            )}
          />
          <div
            className={cn(block, "size-9", headerBreakpoints.searchButton)}
          />
          <div className={cn(block, "size-9")} />
        </div>
      </div>
    </header>
  );
}
