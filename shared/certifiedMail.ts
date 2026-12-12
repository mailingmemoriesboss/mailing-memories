export const CERTIFIED_MAIL_CENTS = 500;

export function withCertifiedMail(cardSubtotal: number, certifiedMail: boolean) {
  return cardSubtotal + (certifiedMail ? CERTIFIED_MAIL_CENTS : 0);
}

export function normalizeCertifiedTracking(value: string) {
  const digits = value.replace(/[\s-]+/g, "");
  return /^\d{20,22}$/.test(digits) ? digits : null;
}
