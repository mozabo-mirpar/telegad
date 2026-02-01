import { IsString, IsOptional } from 'class-validator';

export class CreateUserDto {
  @IsString()
  telegramId: string;

  @IsOptional()
  @IsString()
  telegramUsername?: string;

  @IsOptional()
  @IsString()
  firstName?: string;

  @IsOptional()
  @IsString()
  lastName?: string;

  @IsOptional()
  @IsString()
  photoUrl?: string;
}
