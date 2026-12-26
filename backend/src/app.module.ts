import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { loggerParams } from './common/logging/logger-options';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { ClinicSettingsModule } from './modules/clinic-settings/clinic-settings.module';
import { CspReportModule } from './modules/csp-report/csp-report.module';
import { ErrorLogModule } from './modules/error-log/error-log.module';
import { HealthModule } from './modules/health/health.module';
import { OnboardingModule } from './modules/onboarding/onboarding.module';
import { PatientsModule } from './modules/patients/patients.module';
import { PlatformModule } from './modules/platform/platform.module';
import { ProfessionalsModule } from './modules/professionals/professionals.module';
import { RateLimitModule } from './modules/rate-limit/rate-limit.module';
import { ServicesModule } from './modules/services/services.module';
import { SubscriptionModule } from './modules/subscription/subscription.module';
import { SupportAccessModule } from './modules/support-access/support-access.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { TeamModule } from './modules/team/team.module';
import { PrismaModule } from './prisma/prisma.module';

/** Módulo raiz da API. Cada área do sistema entra aqui como um módulo próprio. */
@Module({
  imports: [
    // As opções saem na montagem, e não no import: o `.env` já foi lido.
    LoggerModule.forRootAsync({ useFactory: () => loggerParams() }),
    PrismaModule,
    ErrorLogModule,
    AuditModule,
    // Antes do limite de tentativas, que pode contar por pessoa.
    AuthModule,
    RateLimitModule,
    HealthModule,
    CspReportModule,
    TeamModule,
    SubscriptionModule,
    ClinicSettingsModule,
    ServicesModule,
    ProfessionalsModule,
    PatientsModule,
    OnboardingModule,
    PlatformModule,
    SupportAccessModule,
    TasksModule,
  ],
})
export class AppModule {}
