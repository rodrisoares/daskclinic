import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

/** Acesso ao banco, disponível para todos os módulos da API. */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
