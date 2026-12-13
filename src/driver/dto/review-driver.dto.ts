import { IsIn, IsOptional, IsString } from 'class-validator';

export const FAULT_ISSUE_CATEGORIES = [
  'ENGINE',
  'BRAKES',
  'TIRES',
  'ELECTRICAL',
  'BODY',
  'TRANSMISSION',
  'SUSPENSION',
  'OTHER',
] as const;

export class ReviewDriverDto {
  @IsIn(['APPROVE', 'REJECT'])
  action: 'APPROVE' | 'REJECT';

  @IsOptional()
  @IsString()
  reason?: string;
}
