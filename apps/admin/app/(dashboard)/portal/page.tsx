import {
  type DeskSearchParams,
  PlayerDeskList,
} from "@/components/portal/player-desk-list";

export default function PortalPage({
  searchParams,
}: {
  searchParams: DeskSearchParams;
}) {
  return <PlayerDeskList kind="transfer" searchParams={searchParams} />;
}
