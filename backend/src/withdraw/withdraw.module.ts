import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Withdraw } from './entities/withdraw.entity';
import { WithdrawService } from './withdraw.service';
import { PlutonModule } from '../pluton/pluton.module';
import { EvmModule } from '../evm/evm.module';
import { UserModule } from '../user/user.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Withdraw]),
    PlutonModule,
    EvmModule,
    forwardRef(() => UserModule),
  ],
  providers: [WithdrawService],
  exports: [WithdrawService],
})
export class WithdrawModule {}
