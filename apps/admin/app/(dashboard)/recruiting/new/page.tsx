import Link from "next/link";
import { Suspense } from "react";

import { getPortalDesk } from "@/actions/portal";
import { DESKS } from "@/components/portal/desks";
import { NewPlayerForm } from "@/components/portal/new-player-form";

function NewRecruitFallback() {
  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="bg-muted h-9 w-64 max-w-full animate-pulse rounded" />
      <div className="bg-muted h-96 w-full animate-pulse rounded-xl" />
    </div>
  );
}

async function NewRecruitContent() {
  const { sports } = await getPortalDesk({ pendingOnly: true });
  const desk = DESKS.high_school;
  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex flex-col gap-1">
        <Link
          href={desk.base}
          className="text-muted-foreground text-xs font-medium tracking-[0.18em] uppercase hover:underline"
        >
          {desk.eyebrow}
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">{desk.add}</h1>
      </div>
      <NewPlayerForm sports={sports} kind="high_school" />
    </div>
  );
}

export default function NewRecruitPage() {
  return (
    <Suspense fallback={<NewRecruitFallback />}>
      <NewRecruitContent />
    </Suspense>
  );
}
