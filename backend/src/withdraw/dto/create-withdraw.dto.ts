import { IsString, IsNumber, IsNotEmpty } from 'class-validator';

export class CreateWithdrawDto {
  /** Amount in token smallest units (e.g. 6 decimals for USDT). */
  @IsString()
  @IsNotEmpty()
  amount: string;

  @IsString()
  @IsNotEmpty()
  destinationAddress: string;

  @IsNumber()
  destinationChainId: number;

  @IsNumber()
  destinationCoinType: number;

  @IsString()
  @IsNotEmpty()
  destinationTokenAddress: string;
}
