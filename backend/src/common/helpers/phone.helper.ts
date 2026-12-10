import { AppException } from '../exceptions/app.exception';

/** Normalises an Indian mobile number to "+91 XXXXX XXXXX". */
export function normalizeIndianPhone(input: string): string {
  let digits = String(input || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (!/^[6-9]\d{9}$/.test(digits)) {
    throw new AppException(
      'Enter a valid 10-digit Indian mobile number',
      'VALIDATION_ERROR',
    );
  }
  return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
}

export function phoneKey(normalized: string): string {
  return normalized.replace(/\D/g, '');
}
