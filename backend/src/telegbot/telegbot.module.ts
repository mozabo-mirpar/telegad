import { Module } from '@nestjs/common';
import { TelegbotService } from './telegbot.service';

@Module({
  providers: [TelegbotService],
  exports: [TelegbotService],
})
export class TelegbotModule {}
