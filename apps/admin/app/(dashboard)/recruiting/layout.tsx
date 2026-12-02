import { AreaGate } from "@/components/area-gate";

/** High school recruiting: admins and recruiting staff. Everyone else gets a 404. */
export default function RecruitingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AreaGate area="recruiting">{children}</AreaGate>;
}
