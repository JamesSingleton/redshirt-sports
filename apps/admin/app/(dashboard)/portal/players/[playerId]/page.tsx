import {
  PlayerDeskPage,
  type PlayerParams,
} from "@/components/portal/player-desk-page";

export default function PortalPlayerPage({ params }: { params: PlayerParams }) {
  return <PlayerDeskPage kind="transfer" params={params} />;
}
