import {
  type DeskSearchParams,
  PlayerDeskList,
} from "@/components/portal/player-desk-list";

export default function RecruitingPage({
  searchParams,
}: {
  searchParams: DeskSearchParams;
}) {
  return <PlayerDeskList kind="high_school" searchParams={searchParams} />;
}
