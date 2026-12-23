export function normalizePhoneNumber(value: string): string {
  return value.replace(/[^0-9]+/g, '');
}

export function isValidPhoneNumber(value: string): boolean {
  const digits = normalizePhoneNumber(value);
  return digits.length >= 10 && digits.length <= 15;
}

export function isEmailIdentifier(value: string): boolean {
  return value.includes('@');
}
