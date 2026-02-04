import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdRequest } from './entities/ad-request.entity';
import { AdRequestService } from './ad-request.service';
import { UserChannel } from '../user-channel/entities/user-channel.entity';
import { Post } from '../post/entities/post.entity';
import { UserModule } from '../user/user.module';
import { WithdrawModule } from '../withdraw/withdraw.module';
import { TelegbotModule } from '../telegbot/telegbot.module';
import { BalanceTransactionModule } from '../balance-transaction/balance-transaction.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([AdRequest, UserChannel, Post]),
    forwardRef(() => UserModule),
    forwardRef(() => WithdrawModule),
    TelegbotModule,
    BalanceTransactionModule,
  ],
  providers: [AdRequestService],
  exports: [AdRequestService],
})
export class AdRequestModule {}
