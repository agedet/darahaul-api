import { IsIn, IsOptional, IsString } from 'class-validator';

export const IDENTITY_DOCUMENT_TYPES = [
  'National_Id',
  'Passport',
  'Drivers_License',
] as const;

/**
 * Multipart onboarding payload. All values arrive as strings because
 * the request is sent as FormData; numeric/date parsing happens in the
 * service layer.
 */
export class SubmitDriverOnboardingDto {
  @IsString()
  first_name: string;

  @IsString()
  last_name: string;

  @IsOptional()
  @IsString()
  middle_name?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsString()
  phone_number: string;

  @IsString()
  age: string;

  @IsString()
  gender: string;

  @IsString()
  height: string;

  @IsString()
  blood_group: string;

  @IsOptional()
  @IsString()
  date_of_birth?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  emergency_phone?: string;

  @IsOptional()
  @IsString()
  emergency_contact_name?: string;

  @IsOptional()
  @IsString()
  license_number?: string;

  @IsIn(IDENTITY_DOCUMENT_TYPES)
  document_type: string;

  @IsString()
  document_number: string;

  @IsString()
  issuing_country: string;

  @IsString()
  referee_name: string;

  @IsString()
  referee_phone: string;

  @IsOptional()
  @IsString()
  referee_relationship?: string;

  @IsString()
  guarantor_name: string;

  @IsString()
  guarantor_phone: string;

  @IsOptional()
  @IsString()
  guarantor_relationship?: string;
}
