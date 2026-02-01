import { Module } from '@nestjs/common';
import { PlutonService } from './pluton.service';

@Module({
  providers: [PlutonService],
  exports: [PlutonService],
})
export class PlutonModule {}
