import {
  PlayerDeskPage,
  type PlayerParams,
} from "@/components/portal/player-desk-page";

export default function RecruitPage({ params }: { params: PlayerParams }) {
  return <PlayerDeskPage kind="high_school" params={params} />;
}
