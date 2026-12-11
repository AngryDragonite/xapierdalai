import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { ApiExceptionFilter } from './../src/common/api-exception.filter';
import { createValidationPipe } from './../src/common/validation';

/** Needs a migrated PostgreSQL (DATABASE_URL). Run with E2E_DATABASE=1 npm run test:e2e. */
const maybe = process.env.E2E_DATABASE ? describe : describe.skip;

maybe('Auth + goals (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(createValidationPipe());
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated access with ApiErrorDto', async () => {
    const res = await request(app.getHttpServer()).get('/api/me').expect(401);
    expect(res.body).toMatchObject({ statusCode: 401, code: 'UNAUTHORIZED' });
  });

  it('register → create goal → complete idempotently', async () => {
    const suffix = Date.now().toString(36);
    const reg = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: `e2e-${suffix}@example.com`, password: 'secret123', username: `e2e_${suffix}`, age: 20, gender: 'OTHER' })
      .expect(201);
    const auth = { Authorization: `Bearer ${reg.body.accessToken}` };
    const goal = await request(app.getHttpServer()).post('/api/goals').set(auth).send({ title: 'Test', type: 'ONE_TIME' }).expect(201);
    const op = { clientOpId: `op-${suffix}-1`, clientTimestamp: new Date().toISOString() };
    const a = await request(app.getHttpServer()).post(`/api/goals/${goal.body.id}/complete`).set(auth).send(op).expect(200);
    const b = await request(app.getHttpServer()).post(`/api/goals/${goal.body.id}/complete`).set(auth).send(op).expect(200);
    expect(a.body.duplicate).toBe(false);
    expect(b.body.duplicate).toBe(true);
    await request(app.getHttpServer()).delete('/api/me').set(auth).expect(204);
  });
});
