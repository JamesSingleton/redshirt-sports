import { AreaGate } from "@/components/area-gate";

/** Read-only ballots: admins and ballot viewers. Everyone else gets a 404. */
export default function BallotsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AreaGate area="ballots">{children}</AreaGate>;
}
