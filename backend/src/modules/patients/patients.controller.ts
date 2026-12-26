import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { RequirePermission } from '../../common/access/access.decorators';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { Client, CurrentAuth } from '../auth/current-auth.decorator';
import { RateLimit } from '../rate-limit/rate-limit.guard';
import type {
  PatientsList,
  PatientSuggestion,
  PatientView,
  Tag,
  TagRef,
} from './patient-view';
import {
  CheckPatientDto,
  CreatePatientDto,
  ListPatientsDto,
  SuggestPatientsDto,
  TagNameDto,
  UpdatePatientDto,
} from './patients.dto';
import { type PatientCheck, PatientsService } from './patients.service';
import { TagsService } from './tags.service';

/** Os pacientes da clínica. Quem só atende consulta; dono e recepção gravam. */
@Controller()
@RequirePermission('patients.edit', 'ALL')
@RateLimit({ name: 'patients', limit: 120, windowSeconds: 60, by: 'user' })
export class PatientsController {
  constructor(
    private readonly patients: PatientsService,
    private readonly tags: TagsService,
  ) {}

  @Get('patients')
  @RequirePermission('patients.edit', 'VIEW')
  list(
    @Query() query: ListPatientsDto,
    @CurrentAuth() auth: AuthSession,
  ): Promise<PatientsList> {
    return this.patients.list(auth, query);
  }

  /** Um pedido a cada letra: o limite é só dele. */
  @Get('patients/suggestions')
  @RequirePermission('patients.edit', 'VIEW')
  @RateLimit({
    ...{ name: 'patient-suggestions', limit: 120 },
    ...{ windowSeconds: 60, by: 'user' },
  })
  async suggest(
    @Query() query: SuggestPatientsDto,
    @CurrentAuth() auth: AuthSession,
  ): Promise<{ patients: PatientSuggestion[] }> {
    return { patients: await this.patients.suggest(auth, query) };
  }

  /** Vai no corpo, para o CPF não ficar no endereço. */
  @Post('patients/check')
  @HttpCode(200)
  check(
    @Body() body: CheckPatientDto,
    @CurrentAuth() auth: AuthSession,
  ): Promise<PatientCheck> {
    return this.patients.check(auth, body);
  }

  @Get('patients/:id')
  @RequirePermission('patients.edit', 'VIEW')
  view(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentAuth() auth: AuthSession,
  ): Promise<PatientView> {
    return this.patients.view(auth, id);
  }

  @Post('patients')
  @HttpCode(200)
  create(
    @Body() body: CreatePatientDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<PatientView> {
    return this.patients.create(auth, body, client);
  }

  @Patch('patients/:id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdatePatientDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<PatientView> {
    return this.patients.update(auth, id, body, client);
  }

  @Post('patients/:id/deactivate')
  @HttpCode(200)
  @RequirePermission('patients.deactivate', 'ALL')
  deactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<PatientView> {
    return this.patients.setActive(auth, id, false, client);
  }

  @Post('patients/:id/reactivate')
  @HttpCode(200)
  @RequirePermission('patients.deactivate', 'ALL')
  reactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<PatientView> {
    return this.patients.setActive(auth, id, true, client);
  }

  @Get('patient-tags')
  @RequirePermission('patients.edit', 'VIEW')
  async listTags(@CurrentAuth() auth: AuthSession): Promise<{ tags: Tag[] }> {
    return { tags: await this.patients.clinicTags(auth) };
  }

  @Post('patient-tags')
  @HttpCode(200)
  createTag(
    @Body() { name }: TagNameDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<{ tag: TagRef; tags: Tag[] }> {
    return this.tags.create(auth, name, client);
  }

  /** Mudar e apagar uma etiqueta mexe em todos os pacientes: só donos. */
  @Patch('patient-tags/:id')
  @RequirePermission('clinic.settings')
  async renameTag(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { name }: TagNameDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<{ tags: Tag[] }> {
    return { tags: await this.tags.rename(auth, id, name, client) };
  }

  @Delete('patient-tags/:id')
  @RequirePermission('clinic.settings')
  async removeTag(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<{ tags: Tag[] }> {
    return { tags: await this.tags.remove(auth, id, client) };
  }
}
