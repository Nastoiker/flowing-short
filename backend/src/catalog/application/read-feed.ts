import { MAX_OFFSET, Page, PageInput, parsePage } from './pagination';

export class InvalidFeedQuery extends Error {}
export interface FeedQuery extends Page {
  sort: 'recent' | 'popular';
}
export interface FeedReader {
  fetch(query: FeedQuery): Promise<unknown[]>;
}
export class ReadFeed {
  constructor(private readonly reader: FeedReader) {}
  async execute(input: PageInput & { sort?: unknown }) {
    const page = parsePage(input);
    const sort = input.sort === undefined ? 'recent' : input.sort;
    if (!page || (sort !== 'recent' && sort !== 'popular'))
      throw new InvalidFeedQuery('Invalid feed pagination or sort');
    const { limit, offset } = page;
    const rows = await this.reader.fetch({ limit: limit + 1, offset, sort });
    const hasMore = rows.length > limit && offset + limit <= MAX_OFFSET;
    return {
      items: rows.slice(0, limit),
      hasMore,
      nextOffset: hasMore ? offset + limit : null,
    };
  }
}
