import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserChannel } from './entities/user-channel.entity';
import { UserChannelService } from './user-channel.service';
import { TelegbotModule } from '../telegbot/telegbot.module';
import { AdRequestModule } from '../ad-request/ad-request.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([UserChannel]),
    TelegbotModule,
    forwardRef(() => AdRequestModule),
  ],
  providers: [UserChannelService],
  exports: [UserChannelService],
})
export class UserChannelModule {}
