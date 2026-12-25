import { Module } from '@nestjs/common';
import { FileStorage } from './file-storage';

/** Os arquivos enviados pelas pessoas. */
@Module({ providers: [FileStorage], exports: [FileStorage] })
export class StorageModule {}
