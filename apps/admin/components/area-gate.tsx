import { Suspense } from "react";

import { type Area, requireArea } from "@/lib/access";

/** Shaped like the pages' own loading states: a title, then the content. */
function AreaFallback() {
  return (
    <div className="flex flex-col gap-6 p-6" aria-busy>
      <div className="bg-muted h-9 w-64 max-w-full animate-pulse rounded" />
      <div className="bg-muted h-80 w-full animate-pulse rounded-xl" />
    </div>
  );
}

async function Gate({
  area,
  children,
}: {
  area: Area;
  children: React.ReactNode;
}) {
  await requireArea(area);
  return children;
}

/**
 * An area layout's access check. Reading the session needs request headers,
 * so it waits inside Suspense: outside one it blocks every page in the area
 * from prerendering its shell and from instant navigation.
 */
export function AreaGate({
  area,
  children,
}: {
  area: Area;
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<AreaFallback />}>
      <Gate area={area}>{children}</Gate>
    </Suspense>
  );
}
