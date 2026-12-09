import { Global, Module } from '@nestjs/common';
import { FileService, S3FileService } from './file.service';

@Global()
@Module({
  providers: [{ provide: FileService, useClass: S3FileService }],
  exports: [FileService],
})
export class FilesModule {}
