import { Global, Module } from '@nestjs/common';
import { ColumnCipher } from './column-cipher';

@Global()
@Module({
  providers: [ColumnCipher],
  exports: [ColumnCipher],
})
export class CryptoModule {}
