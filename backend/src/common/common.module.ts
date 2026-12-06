import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

/** Global: PrismaService is injectable everywhere. Owner: backend-core agent. */
@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class CommonModule {}
