import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma-service';
import type { Page } from '../application/pagination';

type Section = 'videos' | 'tags' | 'channels' | 'musics';

// SQLite's LIKE treats % and _ as wildcards even in bound parameters.
// Escape the marker itself too, then append the only intended wildcard.
function prefix(value: string) {
  return Prisma.sql`LIKE ${value.replace(/[!%_]/g, '!$&') + '%'} ESCAPE '!'`;
}

function matchingRows(section: Section, term: string) {
  const match = prefix(term);
  if (section === 'channels') {
    return Prisma.sql`
      SELECT id FROM UserModel
      WHERE isActive = 1 AND login ${match}
      ORDER BY id ASC`;
  }
  if (section === 'musics') {
    return Prisma.sql`
      SELECT m.id FROM Music m JOIN UserModel u ON u.id = m.userId
      WHERE u.isActive = 1 AND m.name ${match}
      ORDER BY m.id ASC`;
  }

  // EXISTS keeps videos with several matching tags in a single page slot.
  const predicate =
    section === 'tags'
      ? Prisma.sql`EXISTS (
          SELECT 1 FROM TagOnVideo tv JOIN Tag t ON t.id = tv.tagId
          WHERE tv.videoId = v.id AND t.name ${prefix('#' + term)}
        )`
      : Prisma.sql`(v.name ${match} OR v.alias ${match})`;
  return Prisma.sql`
    SELECT v.id FROM Video v JOIN UserModel u ON u.id = v.userId
    WHERE v.isActive = 1 AND u.isActive = 1 AND ${predicate}
    ORDER BY v.createdAt DESC, v.id DESC`;
}

// Only hydrate one page with Prisma relations. Callers must repeat the
// visibility predicate and order because SQL IN does not preserve either.
export async function searchPageIds(
  db: PrismaService,
  section: Section,
  term: string,
  page: Page,
): Promise<string[]> {
  const rows = await db.$queryRaw<{ id: string }[]>`
    ${matchingRows(section, term)}
    LIMIT ${page.limit} OFFSET ${page.offset}`;
  return rows.map(({ id }) => id);
}
