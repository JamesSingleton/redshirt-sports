import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import CustomImage from "@/components/sanity-image";
import type { SearchEntities } from "@/lib/search/search-entities";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="kicker mb-3 text-muted-foreground">{title}</h2>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {children}
      </ul>
    </section>
  );
}

const CARD =
  "relative flex min-h-16 items-center gap-3 rounded-lg border bg-card p-3 hover:bg-muted";

/** Stretches a card's one link over the whole card. */
const CARD_LINK = "font-semibold leading-snug after:absolute after:inset-0";

/**
 * Teams, players, writers and pinned pages that match, above the stories:
 * what most searches are looking for.
 */
export function SearchEntitySections({
  entities,
}: {
  entities: SearchEntities;
}) {
  const { shortcuts, teams, players, people } = entities;
  let position = 0;
  const next = () => {
    position += 1;
    return position;
  };

  return (
    <>
      {shortcuts.length > 0 ? (
        <Section title="Go to">
          {shortcuts.map((shortcut) => (
            <li key={shortcut._id} className={CARD}>
              <div className="min-w-0 flex-1">
                <Link
                  href={shortcut.path}
                  data-search-position={next()}
                  data-search-type="shortcut"
                  className={CARD_LINK}
                >
                  {shortcut.title}
                </Link>
                {shortcut.description ? (
                  <p className="truncate text-muted-foreground text-sm">
                    {shortcut.description}
                  </p>
                ) : null}
              </div>
              <ArrowRight
                className="size-4 shrink-0 text-primary"
                aria-hidden
              />
            </li>
          ))}
        </Section>
      ) : null}

      {teams.length > 0 ? (
        <Section title="Teams">
          {teams.map((team) => (
            <li key={team._id} className={CARD}>
              <CustomImage
                image={team.image}
                width={40}
                height={40}
                mode="contain"
                className="size-10 shrink-0 object-contain"
                sizes="40px"
              />
              <div className="min-w-0">
                <Link
                  href={`/college/teams/${team.slug}`}
                  prefetch={false}
                  data-search-position={next()}
                  data-search-type="team"
                  className={CARD_LINK}
                >
                  {team.shortName ?? team.name}
                </Link>
                <p className="truncate text-muted-foreground text-sm">
                  {[
                    team.nickname,
                    team.conference?.shortName ?? team.conference?.name,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            </li>
          ))}
        </Section>
      ) : null}

      {players.length > 0 ? (
        <Section title="Players">
          {players.map((player) => (
            <li key={player.id} className={CARD}>
              <div className="min-w-0">
                <Link
                  href={player.path}
                  prefetch={false}
                  data-search-position={next()}
                  data-search-type="player"
                  className={CARD_LINK}
                >
                  {player.name}
                </Link>
                <p className="truncate text-muted-foreground text-sm">
                  {[player.position, player.sport].filter(Boolean).join(" · ")}
                </p>
              </div>
            </li>
          ))}
        </Section>
      ) : null}

      {people.length > 0 ? (
        <Section title="Writers">
          {people.map((person) => (
            <li key={person._id} className={CARD}>
              {person.image ? (
                <CustomImage
                  image={person.image}
                  width={40}
                  height={40}
                  mode="cover"
                  className="size-10 shrink-0 rounded-full object-cover"
                  sizes="40px"
                />
              ) : null}
              <Link
                href={`/people/${person.slug}`}
                prefetch={false}
                data-search-position={next()}
                data-search-type="person"
                className={CARD_LINK}
              >
                {person.name}
              </Link>
            </li>
          ))}
        </Section>
      ) : null}
    </>
  );
}
