import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { EmailModule } from '../email/email.module';
import { LegalModule } from '../legal/legal.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PricesModule } from '../prices/prices.module';
import { AccountController } from './account/account.controller';
import { EmailChangeService } from './account/email-change.service';
import { EmailConfirmController } from './account/email-confirm.controller';
import { PeoplePhotoController } from './account/people-photo.controller';
import { PhotoService } from './account/photo.service';
import { ProfileService } from './account/profile.service';
import { AccessGuard } from './access.guard';
import { AuthController } from './auth.controller';
import { ConfirmationService } from './confirmation.service';
import { LoginAttemptsService } from './login-attempts.service';
import { LoginService } from './login.service';
import { NotMeService } from './not-me.service';
import { PasswordController } from './password.controller';
import { PasswordHasher } from './password-hasher';
import { PasswordService } from './password.service';
import { SecurityNotifier } from './security-notifier';
import { SessionService } from './session.service';
import { NewClinicNotifier } from './signup/new-clinic-notifier';
import { SignupController } from './signup/signup.controller';
import { SignupService } from './signup/signup.service';
import { StorageModule } from '../storage/storage.module';
import { SupportAccessStore } from '../support-access/support-access.store';
import { TokenService } from './token.service';
import { TurnstileService } from './turnstile.service';
import { LoginTicketService } from './two-factor/login-ticket.service';
import { TwoFactorController } from './two-factor/two-factor.controller';
import { TwoFactorService } from './two-factor/two-factor.service';

/**
 * O login e o guard de acesso, que vale para todas as rotas. Entra no
 * `AppModule` antes do limite de tentativas: a regra por pessoa precisa saber
 * quem ela é.
 */
@Module({
  imports: [
    JwtModule.register({}),
    EmailModule,
    NotificationsModule,
    LegalModule,
    PricesModule,
    StorageModule,
  ],
  controllers: [
    AuthController,
    PasswordController,
    TwoFactorController,
    AccountController,
    EmailConfirmController,
    PeoplePhotoController,
    SignupController,
  ],
  providers: [
    TokenService,
    SupportAccessStore,
    SessionService,
    PasswordHasher,
    LoginAttemptsService,
    TurnstileService,
    LoginTicketService,
    SecurityNotifier,
    ConfirmationService,
    TwoFactorService,
    LoginService,
    PasswordService,
    NotMeService,
    ProfileService,
    PhotoService,
    EmailChangeService,
    SignupService,
    NewClinicNotifier,
    { provide: APP_GUARD, useClass: AccessGuard },
  ],
  // O que a equipe e os convites usam da conta de cada pessoa.
  exports: [
    SupportAccessStore,
    TwoFactorService,
    TokenService,
    SessionService,
    PasswordHasher,
    LoginService,
    ConfirmationService,
    SecurityNotifier,
    EmailChangeService,
    SignupService,
    NewClinicNotifier,
    NotificationsModule,
    LegalModule,
    PricesModule,
  ],
})
export class AuthModule {}
