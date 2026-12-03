import { Skeleton } from "@redshirt-sports/ui/components/skeleton";

/** Matches the results page's header, search form, filters and rows. */
export default function Loading() {
  return (
    <>
      <section className="container pt-12 pb-6">
        <Skeleton className="h-9 w-32 rounded sm:h-10" />
        <div className="mt-6 flex max-w-2xl gap-2">
          <Skeleton className="h-9 flex-1 rounded-md" />
          <Skeleton className="h-9 w-20 rounded-md" />
        </div>
      </section>
      <section className="container pb-12 sm:pb-16 lg:pb-20 xl:pb-24">
        <div className="flex flex-wrap gap-2 border-b pb-4">
          {[40, 62, 118, 106, 82, 74, 80].map((width, index) => (
            <Skeleton
              key={index}
              className="h-[30px] rounded-full"
              style={{ width }}
            />
          ))}
        </div>
        <Skeleton className="mt-4 h-5 w-48 rounded" />
        <ol className="divide-y">
          {Array.from({ length: 6 }, (_, index) => (
            <li
              key={index}
              className="grid grid-cols-[1fr_6rem] items-start gap-4 py-5 sm:grid-cols-[1fr_10rem] sm:gap-6"
            >
              <div>
                <Skeleton className="h-4 w-32 rounded" />
                <Skeleton className="mt-2 h-6 w-full rounded" />
                <Skeleton className="mt-2 h-4 w-5/6 rounded" />
                <Skeleton className="mt-3 h-4 w-40 rounded" />
              </div>
              <Skeleton className="aspect-[4/3] w-full rounded-md" />
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
