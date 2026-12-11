import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public } from './auth.decorators';
import { PrismaService } from './prisma.service';

/** GET /api/health – used by the Docker healthcheck, the deploy workflow and uptime monitoring. */
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async check(): Promise<{ status: 'ok' }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException('Database unavailable');
    }
    return { status: 'ok' };
  }
}
