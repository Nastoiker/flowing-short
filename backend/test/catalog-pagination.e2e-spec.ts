import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma-service';
import { SensitiveFieldsInterceptor } from '../src/security/sensitive-fields.interceptor';

describe('Catalog search and pagination', () => {
  let app: INestApplication;
  let db: PrismaService;
  const term = 'Qapage';
  const category = 'qa-pages-category';
  const ids = ['qa-pages-a', 'qa-pages-b', 'qa-pages-c'];
  const get = (url: string) =>
    request(app.getHttpServer()).get('/Video/' + url);
  const keys = (rows: { id: string }[]) => rows.map((row) => row.id);

  beforeAll(async () => {
    if (
      process.env.NODE_ENV !== 'test' ||
      !process.env.DATABASE_URL?.includes('flowing-short-test-')
    )
      throw new Error('Requires disposable SQLite database');
    app = await NestFactory.create(AppModule, { logger: false });
    app.useGlobalInterceptors(new SensitiveFieldsInterceptor());
    await app.init();
    db = app.get(PrismaService);
    await db.firstLevelCategory.create({
      data: {
        id: category,
        name: category,
        alias: category,
        secondLevelCategory: {
          create: { id: category, name: category, alias: category },
        },
      },
    });
    for (const id of ids) {
      const name = term + id;
      await db.tag.create({ data: { id, name: '#' + name } });
      await db.userModel.create({
        data: {
          id,
          login: name,
          email: id + '@example.test',
          authorUrl: id,
          hashpassword: '!no-login!',
          isActive: id !== ids[2],
        },
      });
      await db.music.create({
        data: { id, userId: id, name, alias: id, img: '', music_url: id },
      });
    }
    for (const id of [...ids, 'qa-pages-hidden']) {
      await db.video.create({
        data: {
          id,
          name: term + id,
          alias: id,
          Title: 'Test',
          Description: '',
          isActive: id !== 'qa-pages-hidden',
          createdAt: new Date('2024-01-01T00:00:00Z'),
          duration: 1,
          embed_link: '/example.mp4',
          embed_html: '',
          share_url: '',
          cover_image_url: '',
          Type: 'video',
          width: 180,
          height: 320,
          userId: ids.includes(id) ? id : ids[0],
          secondCategoryId: category,
          tag: { create: ids.slice(0, 2).map((tagId) => ({ tagId })) },
        },
      });
    }
  });

  afterAll(async () => {
    try {
      await db?.firstLevelCategory.deleteMany({ where: { id: category } });
      await db?.music.deleteMany({ where: { id: { in: ids } } });
      await db?.tag.deleteMany({ where: { id: { in: ids } } });
      await db?.userModel.deleteMany({ where: { id: { in: ids } } });
    } finally {
      await app?.close();
    }
  });

  it.each(['', ':'])(
    'supports "%s" route prefixes without losing the first character',
    async (prefix) => {
      const byCategory = await get('category/' + prefix + category).expect(200);
      expect(keys(byCategory.body.videos).sort()).toEqual(ids.slice(0, 2));
      const byTag = await get('tagVideo/' + prefix + term + ids[0]).expect(200);
      expect(keys(byTag.body).sort()).toEqual(ids.slice(0, 2));
      await get('comments/' + prefix + ids[0]).expect(200, []);
      await get('comments/' + prefix + ids[2]).expect(404);
    },
  );

  it.each([term, ':' + term])(
    'returns each public video once for %s',
    async (value) => {
      const { body } = await get('found/' + value).expect(200);
      expect(keys(body.videos)).toEqual([ids[1], ids[0]]);
      expect(keys(body.tags)).toEqual([ids[1], ids[0]]);
      expect(keys(body.channels)).toEqual(ids.slice(0, 2));
      expect(keys(body.musics)).toEqual(ids.slice(0, 2));
      expect(JSON.stringify(body)).not.toContain('@example.test');
    },
  );

  it.each([0, 1, 2])(
    'paginates independently, breaking ties by id, offset %i',
    async (offset) => {
      const params = '?limit=1&offset=' + offset;
      const videos = [ids[1], ids[0]].slice(offset, offset + 1);
      const others = ids.slice(0, 2).slice(offset, offset + 1);
      const single = await get('search/' + term + params).expect(200);
      expect(keys(single.body)).toEqual(videos);
      const { body } = await get('found/:' + term + params).expect(200);
      expect(keys(body.videos)).toEqual(videos);
      expect(keys(body.tags)).toEqual(videos);
      expect(keys(body.channels)).toEqual(others);
      expect(keys(body.musics)).toEqual(others);
    },
  );

  it('trims encoded whitespace and finds a video by alias alone', async () => {
    const { body } = await get('found/%20' + ids[0] + '%20').expect(200);
    expect(keys(body.videos)).toEqual([ids[0]]);
    expect(body).toMatchObject({ channels: [], musics: [], tags: [] });
  });

  it('applies the 12-item default and keeps the lookahead item on the next page', async () => {
    const prefix = 'qa-lookahead-';
    const idsByDate = Array.from({ length: 13 }, (_, index) => prefix + index);
    const template = await db.video.findUniqueOrThrow({ where: { id: ids[0] } });
    for (const [index, id] of idsByDate.entries()) {
      await db.video.create({
        data: {
          ...template,
          id,
          alias: id,
          name: id,
          createdAt: new Date(Date.UTC(2024, 0, 20 - index)),
        },
      });
    }
    const first = await get('found/' + prefix).expect(200);
    const more = await get('found/' + prefix + '?limit=13').expect(200);
    const last = await get('found/' + prefix + '?limit=13&offset=12').expect(200);
    expect(keys(first.body.videos)).toEqual(idsByDate.slice(0, 12));
    expect(keys(more.body.videos)).toEqual(idsByDate);
    expect(keys(last.body.videos)).toEqual(idsByDate.slice(12));
    expect(keys((await get('search/' + prefix).expect(200)).body)).toEqual(
      idsByDate.slice(0, 12),
    );
  });

  it('accepts inclusive pagination caps without repeating earlier results', async () => {
    const params = '?limit=30&offset=10000';
    await get('found/' + term + params).expect(200, {
      videos: [],
      channels: [],
      tags: [],
      musics: [],
    });
    await get('search/' + term + params).expect(200, []);
    await get('feed' + params).expect(200, {
      items: [],
      nextOffset: null,
      hasMore: false,
    });
  });

  it('finds literal punctuation across all four sections', async () => {
    const id = 'qa-punctuation';
    const term = "Qap!_%'ge";
    const name = term + ' demo';
    const template = await db.video.findUniqueOrThrow({ where: { id: ids[0] } });
    try {
      await db.userModel.create({
        data: {
          id,
          login: name,
          email: id + '@example.test',
          authorUrl: id,
          hashpassword: '!no-login!',
        },
      });
      await db.music.create({
        data: { id, userId: id, name, alias: id, img: '', music_url: id },
      });
      await db.tag.create({ data: { id, name: '#' + name } });
      await db.video.create({
        data: {
          ...template,
          id,
          name,
          alias: id,
          userId: id,
          tag: { create: { tagId: id } },
        },
      });
      const { body } = await get('found/' + encodeURIComponent(term)).expect(200);
      for (const section of ['videos', 'tags', 'channels', 'musics']) {
        expect(keys(body[section])).toEqual([id]);
      }
    } finally {
      await db.video.deleteMany({ where: { id } });
      await db.music.deleteMany({ where: { id } });
      await db.tag.deleteMany({ where: { id } });
      await db.userModel.deleteMany({ where: { id } });
    }
  });

  it.each(['Qap_ge', 'Qap%ge'])(
    'matches a literal %s prefix before pagination',
    async (value) => {
      const id = 'qa-literal-' + value;
      const template = await db.video.findUniqueOrThrow({ where: { id: ids[0] } });
      // Newer non-matches must not take the only slot on the first page.
      await db.video.create({
        data: {
          ...template,
          id,
          alias: id,
          name: value + ' demo',
          createdAt: new Date('2023-01-01T00:00:00Z'),
        },
      });
      const query = encodeURIComponent(value) + '?limit=1';
      const { body } = await get('found/' + query).expect(200);
      expect(keys(body.videos)).toEqual([id]);
      expect(body).toMatchObject({ channels: [], musics: [], tags: [] });
      const single = await get('search/' + query).expect(200);
      expect(keys(single.body)).toEqual([id]);
      await get('search/' + query + '&offset=1').expect(200, []);
    },
  );

  it.each([
    'search/Qapage?offset=10001',
    'found/Qapage?limit=0',
    'found/Qapage?offset=1&offset=2',
    'search/Qapage?limit=1&limit=2',
    'feed?limit=0',
    'feed?offset=10001',
    'found/:',
    'found/%20',
    'search/%20',
    'found/:Qapage?offset=-1',
    'search/Qapage?limit=31',
    'feed?limit[]=2',
    'feed?offset=',
    'feed?sort=',
    'feed?limit=1e1',
    'feed?offset[toString]=0',
  ])('rejects malformed %s', async (url) => {
    await get(url).expect(400);
  });
});
