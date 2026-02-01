import { Module, Global } from '@nestjs/common';
import { DepositronService } from './depositron.service';

@Global()
@Module({
  providers: [DepositronService],
  exports: [DepositronService],
})
export class DepositronModule {}
