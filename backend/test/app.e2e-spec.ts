import { Body, Controller, INestApplication, Post } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';
import type { Server } from 'node:http';
import request from 'supertest';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { Public } from '../src/common/auth/decorators.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PG_POOL } from '../src/database/database.module.js';

class TestValidationDto {
  @IsEmail()
  email!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;
}

@Controller('__test-validation')
class TestValidationController {
  @Public()
  @Post()
  create(@Body() dto: TestValidationDto) {
    return dto;
  }
}

interface HealthBody {
  success: boolean;
  message: string;
  data: {
    status: string;
    database: string;
    timestamp: string;
  };
}

interface ErrorBody {
  success: boolean;
  message: string;
  errors: Record<string, string[]> | null;
}

describe('App Foundation (e2e)', () => {
  let app: INestApplication;
  const mockQuery = vi.fn();

  beforeAll(async () => {
    // Environment variables for this suite come from vitest.config.e2e.ts.
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [TestValidationController],
    })
      .overrideProvider(PG_POOL)
      .useValue({
        query: mockQuery,
        end: vi.fn().mockResolvedValue(undefined),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  beforeEach(() => {
    mockQuery.mockReset();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health returns 200 with standard success envelope', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ '?column?': 1 }] });

    const res = await request(app.getHttpServer() as Server)
      .get('/api/v1/health')
      .expect(200);

    const body = res.body as HealthBody;
    expect(body.success).toBe(true);
    expect(body.message).toBe('Service is healthy');
    expect(body.data.status).toBe('ok');
    expect(body.data.database).toBe('ok');
    expect(body.data.timestamp).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
    );
  });

  it('GET /api/v1/health returns 503 with standard error envelope when DB fails', async () => {
    mockQuery.mockRejectedValueOnce(new Error('Connection refused'));

    const res = await request(app.getHttpServer() as Server)
      .get('/api/v1/health')
      .expect(503);

    expect(res.body).toEqual({
      success: false,
      message: 'Service unavailable',
      errors: {
        database: ['Database connection failed'],
      },
    });
  });

  it('GET /api/v1/unknown-route returns 404 with standard error envelope', async () => {
    const res = await request(app.getHttpServer() as Server)
      .get('/api/v1/unknown-route')
      .expect(404);

    expect(res.body).toEqual({
      success: false,
      message: 'Cannot GET /api/v1/unknown-route',
      errors: null,
    });
  });

  it('POST /api/v1/__test-validation returns 422 with per-field errors on invalid payload', async () => {
    const res = await request(app.getHttpServer() as Server)
      .post('/api/v1/__test-validation')
      .send({
        email: 'not-an-email',
        name: '',
        extraField: 'should-be-rejected',
      })
      .expect(422);

    const body = res.body as ErrorBody;
    expect(body.success).toBe(false);
    expect(body.message).toBe('Validation failed');
    expect(body.errors).toBeDefined();
    expect(body.errors?.email).toBeInstanceOf(Array);
    expect(body.errors?.name).toBeInstanceOf(Array);
    expect(body.errors?.extraField).toBeInstanceOf(Array);
  });
});
