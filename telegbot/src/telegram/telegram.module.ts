import { Module } from '@nestjs/common';
import { TelegramService } from './telegram.service';
import { ChannelController } from './channel.controller';
import { FileController } from './file.controller';
import { NotifyController } from './notify.controller';

@Module({
  controllers: [ChannelController, FileController, NotifyController],
  providers: [TelegramService],
  exports: [TelegramService],
})
export class TelegramModule {}
