import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserChannel } from './entities/user-channel.entity';
import { UserChannelService } from './user-channel.service';
import { TelegbotModule } from '../telegbot/telegbot.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([UserChannel]),
    TelegbotModule,
  ],
  providers: [UserChannelService],
  exports: [UserChannelService],
})
export class UserChannelModule {}
