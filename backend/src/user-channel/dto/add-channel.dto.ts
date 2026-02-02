import { IsString, IsNotEmpty, MinLength, IsOptional, IsInt, IsIn } from 'class-validator';

export const AD_TIME_HOURS_VALUES = [1, 3, 6, 12, 24] as const;

export class AddChannelDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  channelUsername: string;

  /** Price for post ad format (free-form, e.g. "100" or "0.5 USDT"). Optional. */
  @IsString()
  @IsOptional()
  postPrice?: string;
}

export class UpdateChannelDto {
  /** Price for post ad format. Optional. */
  @IsString()
  @IsOptional()
  postPrice?: string;

  /** Ad duration: 1, 3, 6, 12, or 24 hours. Optional. */
  @IsInt()
  @IsIn([1, 3, 6, 12, 24])
  @IsOptional()
  adTimeHours?: number;
}
