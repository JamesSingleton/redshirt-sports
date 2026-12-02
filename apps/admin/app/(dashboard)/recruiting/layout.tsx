import { requireArea } from "@/lib/access";

/** High school recruiting: admins and recruiting staff. Everyone else gets a 404. */
export default async function RecruitingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireArea("recruiting");
  return children;
}
