import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { sign } from 'jsonwebtoken';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma-service';
import { SensitiveFieldsInterceptor } from '../src/security/sensitive-fields.interceptor';

describe('Video search and category deletion', () => {
  let app: INestApplication;
  let db: PrismaService;
  const first = 'qa-routes-parent';
  const occupied = 'qa-routes-occupied';
  const empty = 'qa-routes-empty';
  const token = (role: string) => 'Bearer ' + sign(
    { email: `qa-routes-${role}@example.test` }, process.env.JWT_SECRET!, { expiresIn: '5m' },
  );
  const deleteCategory = (id: string) => request(app.getHttpServer())
    .delete('/admin/deleteSecondCategory/' + id);

  beforeAll(async () => {
    if (process.env.NODE_ENV !== 'test' || !process.env.DATABASE_URL?.includes('flowing-short-test-'))
      throw new Error('Requires disposable SQLite database');
    app = await NestFactory.create(AppModule, { logger: false });
    app.useGlobalInterceptors(new SensitiveFieldsInterceptor());
    await app.init();
    db = app.get(PrismaService);
    for (const role of ['admin', 'user']) {
      const id = 'qa-routes-' + role;
      await db.userModel.create({ data: {
        id, login: id, email: id + '@example.test', authorUrl: id, role, hashpassword: '!no-login!',
      } });
    }
    await db.firstLevelCategory.create({ data: {
      id: first, name: first, alias: first, secondLevelCategory: {
        create: [occupied, empty].map(id => ({ id, name: id, alias: id })),
      },
    } });
    await db.video.create({ data: {
      id: 'qa-routes-video', name: 'Проверка поиска', alias: 'qa-routes-alias', Title: 'Тест',
      Description: '', isActive: true, duration: 1, embed_link: '/example.mp4', embed_html: '',
      share_url: '', cover_image_url: '', Type: 'video', width: 180, height: 320,
      userId: 'qa-routes-user', secondCategoryId: occupied,
    } });
  });

  afterAll(async () => {
    try {
      await db?.firstLevelCategory.deleteMany({ where: { id: first } });
      await db?.userModel.deleteMany({ where: { id: { in: ['qa-routes-admin', 'qa-routes-user'] } } });
    } finally { await app?.close(); }
  });

  it.each(['Проверка по', 'qa-routes-ali'])('matches name or alias prefix %s', async term => {
    const response = await request(app.getHttpServer()).get('/Video/search/' + encodeURIComponent(term)).expect(200);
    expect(response.body.map(video => video.id)).toEqual(['qa-routes-video']);
  });

  it('returns an empty list for a missing prefix', async () => {
    await request(app.getHttpServer()).get('/Video/search/qa-routes-missing').expect(200, []);
  });

  it('protects deletion and deletes only an empty subcategory', async () => {
    await deleteCategory(empty).expect(401);
    await deleteCategory(empty).set('Authorization', token('user')).expect(403);
    await deleteCategory(empty).set('Authorization', token('admin')).expect(200, { id: empty });
    await deleteCategory(empty).set('Authorization', token('admin')).expect(404);
    expect(await db.firstLevelCategory.findUnique({ where: { id: first } })).toBeTruthy();
  });

  it('rejects cascading removal of subcategories or videos', async () => {
    await deleteCategory(occupied).set('Authorization', token('admin')).expect(409);
    await request(app.getHttpServer()).delete('/admin/deleteFirstCategory')
      .set('Authorization', token('admin')).send({ id: first }).expect(409);
    expect(await db.video.findUnique({ where: { id: 'qa-routes-video' } })).toBeTruthy();
  });
});
