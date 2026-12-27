import { ServiceUnavailableException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { PG_POOL } from '../database/database.module.js';
import { HealthService } from './health.service.js';

describe('HealthService', () => {
  it('returns ok status and UTC ISO timestamp when database responds', async () => {
    const mockPool = {
      query: vi.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HealthService,
        {
          provide: PG_POOL,
          useValue: mockPool,
        },
      ],
    }).compile();

    const service = module.get<HealthService>(HealthService);
    const result = await service.check();

    expect(mockPool.query).toHaveBeenCalledWith('SELECT 1');
    expect(result.status).toBe('ok');
    expect(result.database).toBe('ok');
    expect(result.timestamp).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
    );
  });

  it('throws ServiceUnavailableException (503) without leaking DB details when query fails', async () => {
    const mockPool = {
      query: vi
        .fn()
        .mockRejectedValue(
          new Error('password authentication failed for user "secret_user"'),
        ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HealthService,
        {
          provide: PG_POOL,
          useValue: mockPool,
        },
      ],
    }).compile();

    const service = module.get<HealthService>(HealthService);

    await expect(service.check()).rejects.toThrow(ServiceUnavailableException);

    try {
      await service.check();
    } catch (error) {
      expect(error).toBeInstanceOf(ServiceUnavailableException);
      const response = (error as ServiceUnavailableException).getResponse();
      const serialized = JSON.stringify(response);
      expect(serialized).not.toContain('secret_user');
      expect(serialized).not.toContain('password authentication failed');
    }
  });
});
