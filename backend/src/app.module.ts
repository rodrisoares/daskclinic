import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';

/** Módulo raiz da API. Cada área do sistema entra aqui como um módulo próprio. */
@Module({
  imports: [PrismaModule],
})
export class AppModule {}
