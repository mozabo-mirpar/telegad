import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Deposit } from './entities/deposit.entity';
import { DepositService } from './deposit.service';
import { DepositronModule } from '../depositron/depositron.module';
import { UserModule } from '../user/user.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Deposit]),
    DepositronModule,
    forwardRef(() => UserModule),
  ],
  providers: [DepositService],
  exports: [DepositService],
})
export class DepositModule {}
