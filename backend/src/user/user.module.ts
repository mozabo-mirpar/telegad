import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserController } from './user.controller';
import { UserService } from './user.service';
import { User } from './entities/user.entity';
import { AuthModule } from '../auth/auth.module';
import { WithdrawModule } from '../withdraw/withdraw.module';
import { UserChannelModule } from '../user-channel/user-channel.module';
import { PostModule } from '../post/post.module';
import { AdRequestModule } from '../ad-request/ad-request.module';
import { DepositModule } from '../deposit/deposit.module';
import { BalanceTransactionModule } from '../balance-transaction/balance-transaction.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([User]),
    forwardRef(() => AuthModule),
    forwardRef(() => WithdrawModule),
    UserChannelModule,
    forwardRef(() => PostModule),
    AdRequestModule,
    forwardRef(() => DepositModule),
    BalanceTransactionModule,
  ],
  controllers: [UserController],
  providers: [UserService],
  exports: [UserService],
})
export class UserModule {}
