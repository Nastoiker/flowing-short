export interface PageInput {
  limit?: unknown;
  offset?: unknown;
}

export interface Page {
  limit: number;
  offset: number;
}

export const MAX_OFFSET = 10000;

// HTTP query parameters may contain arrays or objects. Never coerce them.
export function parsePage({
  limit = '12',
  offset = '0',
}: PageInput): Page | null {
  if (
    typeof limit !== 'string' ||
    !/^\d+$/.test(limit) ||
    typeof offset !== 'string' ||
    !/^\d+$/.test(offset)
  )
    return null;

  const page = { limit: Number(limit), offset: Number(offset) };
  if (page.limit < 1 || page.limit > 30 || page.offset > MAX_OFFSET)
    return null;
  return page;
}
