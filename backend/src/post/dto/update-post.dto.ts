import { IsOptional, IsISO8601, ValidateIf } from 'class-validator';

export class UpdatePostDto {
  /** Scheduled publish date and time (ISO 8601). Optional; pass null to clear. */
  @ValidateIf((_, v) => v != null)
  @IsISO8601()
  @IsOptional()
  scheduledPublishAt?: string | null;
}
