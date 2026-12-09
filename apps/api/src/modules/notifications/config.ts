/** Delivery settings, read from the environment when used. Nothing here has a built-in address or key. */
export function pushConfig(): { publicKey: string; privateKey: string; subject: string } | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim();
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
}

export function emailConfig(): { smtpUrl: string; from: string } | null {
  const smtpUrl = process.env.SMTP_URL?.trim();
  const from = process.env.MAIL_FROM?.trim();
  return smtpUrl && from ? { smtpUrl, from } : null;
}

/** The address people use in the browser, for links inside emails. */
export function appUrl(): string | null {
  return process.env.APP_URL?.trim().replace(/\/+$/, "") || null;
}
