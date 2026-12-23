import { IsUUID } from 'class-validator';

export class AcceptDocumentDto {
  @IsUUID()
  versionId: string;
}
