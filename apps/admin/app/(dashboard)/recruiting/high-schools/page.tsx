import {
  HighSchoolsPage,
  type HighSchoolsSearchParams,
} from "@/components/portal/high-schools-page";

export default function Page({
  searchParams,
}: {
  searchParams: HighSchoolsSearchParams;
}) {
  return <HighSchoolsPage kind="high_school" searchParams={searchParams} />;
}
