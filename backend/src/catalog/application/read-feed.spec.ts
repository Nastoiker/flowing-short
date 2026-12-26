import { InvalidFeedQuery, ReadFeed } from './read-feed';
describe('bounded feed query', () => {
  it('reads one look-ahead row and returns stable pagination metadata', async () => {
    const fetch = jest.fn(async () => [{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
    expect(
      await new ReadFeed({ fetch }).execute({
        limit: '2',
        offset: '0',
        sort: 'popular',
      }),
    ).toEqual({
      items: [{ id: 'a' }, { id: 'b' }],
      hasMore: true,
      nextOffset: 2,
    });
    expect(fetch).toHaveBeenCalledWith({
      limit: 3,
      offset: 0,
      sort: 'popular',
    });
  });
  it('uses the default window for omitted parameters only', async () => {
    const fetch = jest.fn(async () => []);
    expect(await new ReadFeed({ fetch }).execute({})).toEqual({
      items: [],
      hasMore: false,
      nextOffset: null,
    });
    expect(fetch).toHaveBeenCalledWith({
      limit: 13,
      offset: 0,
      sort: 'recent',
    });
  });

  it('never advertises a next page past the allowed offset', async () => {
    const fetch = jest.fn(async () =>
      Array.from({ length: 31 }, (_, id) => ({ id })),
    );
    const page = await new ReadFeed({ fetch }).execute({
      limit: '30',
      offset: '10000',
    });
    expect(page.items).toHaveLength(30);
    expect(page.nextOffset).toBeNull();
    expect(page.hasMore).toBe(false);
  });

  it.each([
    { limit: '0' },
    { limit: '0x10' },
    { limit: ' 2' },
    { offset: '1.0' },
    { offset: ['2'] },
    { offset: { toString: '0' } },
    { limit: '100000' },
    { offset: '-1' },
    { offset: '10001' },
    { sort: 'random' },
    { limit: 'NaN' },
  ])('rejects invalid query %p', async (input) => {
    const fetch = jest.fn();
    await expect(new ReadFeed({ fetch }).execute(input)).rejects.toBeInstanceOf(
      InvalidFeedQuery,
    );
    expect(fetch).not.toHaveBeenCalled();
  });
});
