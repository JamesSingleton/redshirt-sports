import { AreaGate } from "@/components/area-gate";

/** The transfer portal desk: admins and portal staff. Everyone else gets a 404. */
export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AreaGate area="portal">{children}</AreaGate>;
}
