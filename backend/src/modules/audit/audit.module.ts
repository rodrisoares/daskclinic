import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit.service';

/** A auditoria, usada por todos os módulos. */
@Global()
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}
