import * as request from 'supertest';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma-service';
import { SensitiveFieldsInterceptor } from '../src/security/sensitive-fields.interceptor';
import { sign } from 'jsonwebtoken';

describe('Public privacy and video visibility', () => {
  let app, db: PrismaService;
  beforeAll(async () => {
    if (!process.env.DATABASE_URL?.includes('flowing-short-test-')) throw new Error('Isolated database required');
    app = await NestFactory.create(AppModule, { logger: false });
    app.useGlobalInterceptors(new SensitiveFieldsInterceptor()); await app.init(); db = app.get(PrismaService);
    for (const id of ['privacy-owner','privacy-banned']) await db.userModel.create({ data: { id, email: id+'@example.invalid', phone: 'synthetic-phone', login: id, authorUrl: id, hashpassword: 'disabled', isActive: id !== 'privacy-banned' } });
    await db.firstLevelCategory.create({ data: { id: 'privacy-first', name: 'First', alias: 'first' } });
    await db.secondLevelCategory.create({ data: { id: 'privacy-second', name: 'Privacy second', alias: 'privacy', firstLevelId: 'privacy-first' } });
    await db.tag.create({ data: { id: 'privacy-tag', name: '#privacy' } });
    for (const id of ['visible','hidden','banned']) {
      await db.video.create({ data: { id: 'privacy-'+id, name: 'Privacy '+id, alias: 'privacy-'+id, Title: id, Description: '', isActive: id !== 'hidden', duration: 1, embed_link: '/privacy-'+id+'.mp4', embed_html: '', share_url: '', cover_image_url: '', Type: 'video', width: 180, height: 320, userId: id === 'banned' ? 'privacy-banned' : 'privacy-owner', secondCategoryId: 'privacy-second', tag: { create: { tagId: 'privacy-tag' } } } });
    }
  });
  afterAll(async () => {
    if (db) {
      await db.video.deleteMany({ where: { id: { startsWith: 'privacy-' } } });
      await db.tag.deleteMany({ where: { id: 'privacy-tag' } });
      await db.firstLevelCategory.deleteMany({ where: { id: 'privacy-first' } });
      await db.userModel.deleteMany({ where: { id: { in: ['privacy-owner','privacy-banned'] } } });
    }
    await app?.close();
  });
  it('removes contacts recursively from public profiles, lists and media', async () => {
    for (const route of ['/user','/user/privacy-owner','/Video','/Video/found/:Privacy','/Video/comments/:privacy-visible']) {
      const response = await request(app.getHttpServer()).get(route).expect(200);
      expect(JSON.stringify(response.body)).not.toMatch(/"(?:email|phone|hashpassword)":/);
    }
  });
  it('retains the authenticated account contacts but strips nested accounts', async () => {
    const token = sign({ email: 'privacy-owner@example.invalid' }, process.env.JWT_SECRET!);
    const response = await request(app.getHttpServer()).get('/auth/authByJwt').set('Authorization','Bearer '+token).expect(200);
    expect(response.body.email).toBe('privacy-owner@example.invalid');
    expect(response.body.phone).toBe('synthetic-phone');
    expect(response.body).not.toHaveProperty('hashpassword');
  });
  it('excludes hidden videos and banned authors across legacy public reads', async () => {
    for (const route of ['/Video','/Video/feed','/Video/found/:Privacy','/Video/category/:privacy','/Video/tagVideo/:privacy','/user/privacy-owner']) {
      const response = await request(app.getHttpServer()).get(route).expect(200);
      const body = JSON.stringify(response.body);
      expect(body).toContain('/privacy-visible.mp4');
      expect(body).not.toContain('/privacy-hidden.mp4');
      expect(body).not.toContain('/privacy-banned.mp4');
    }
    const token = sign({ email: 'privacy-owner@example.invalid' }, process.env.JWT_SECRET!);
    for (const id of ['hidden','banned']) {
      await request(app.getHttpServer()).get('/Video/privacy-'+id).set('Authorization','Bearer '+token).expect(404);
      await request(app.getHttpServer()).post('/Video/videoWatch').send({ videoId: 'privacy-'+id }).expect(404);
      await request(app.getHttpServer()).get('/Video/comments/:privacy-'+id).expect(404);
    }
  });
});
