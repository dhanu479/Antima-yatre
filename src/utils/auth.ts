import { StaffAccount, StaffRole, StaffSession } from '../types/antima';

export type StaffEmailStatus = 'not_found' | 'needs_setup' | 'ready' | 'wrong_role';

export const SESSION_DURATION_MS = 8 * 60 * 60 * 1000; // 8 hours
export const STAFF_RESET_CODE_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const MIN_PASSWORD_LENGTH = 6;

export function normalizeEmail(email: string): string {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function normalizeCode(code: string): string {
  return typeof code === 'string' ? code.trim().toUpperCase().replace(/\s+/g, '') : '';
}

export function generateRandomHex(byteLength = 16): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(byteLength);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let out = '';
  while (out.length < byteLength * 2) {
    out += Math.floor(Math.random() * 16).toString(16);
  }
  return out.slice(0, byteLength * 2);
}

export function generateSalt(): string {
  return generateRandomHex(16);
}

export function generateSessionToken(): string {
  return generateRandomHex(24);
}

export function generateRecoveryKey(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (len: number): string => {
    const bytes = new Uint8Array(len);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < len; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    return Array.from(bytes)
      .map((b) => alphabet[b % alphabet.length])
      .join('');
  };
  return `AY-${pick(4)}-${pick(4)}-${pick(4)}`;
}

export function generateOneTimeResetCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const raw = Array.from(bytes)
    .map((b) => alphabet[b % alphabet.length])
    .join('');
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

function encodeUtf8Bytes(input: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(input);
  }
  const encoded = unescape(encodeURIComponent(input));
  const bytes = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) {
    bytes[i] = encoded.charCodeAt(i);
  }
  return bytes;
}

// Pure-JS UTF-8-safe SHA-256 fallback producing bit-identical output to Web Crypto SHA-256
export function sha256PureJs(input: string): string {
  const bytes = encodeUtf8Bytes(input);
  const rightRotate = (value: number, amount: number) =>
    (value >>> amount) | (value << (32 - amount));

  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  const words: number[] = [];
  const bitLength = bytes.length * 8;

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;
  const isComposite: Record<number, number> = {};

  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = candidate;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  // Append 0x80 byte and zero-pad to 56 mod 64 bytes
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  for (let i = 0; i < padded.length - 8; i++) {
    words[i >> 2] = (words[i >> 2] || 0) | (padded[i] << (((3 - i) % 4) * 8));
  }
  const hiWord = Math.floor(bitLength / maxWord) | 0;
  const loWord = bitLength | 0;
  words[(padded.length - 8) >> 2] = hiWord;
  words[(padded.length - 4) >> 2] = loWord;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];

      const temp1 =
        (hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i] || 0
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0)) |
        0;

      const temp2 =
        ((rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]))) |
        0;

      hash.unshift((temp1 + temp2) | 0);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }

    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  let result = '';
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j >= 0; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

export async function hashSecret(secret: string, salt: string): Promise<string> {
  const payload = `${salt}:${secret}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const data = encodeUtf8Bytes(payload);
      const digest = await crypto.subtle.digest('SHA-256', data.buffer as ArrayBuffer);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fallback to pure JS UTF-8 SHA-256 if SubtleCrypto fails in restricted iframe
    }
  }
  return sha256PureJs(payload);
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Verifies a password against a stored salted SHA-256 hash.
 * Checks exact password first, and falls back to trimmed password for backward
 * compatibility with hashes created before exact-byte password handling.
 */
export async function verifyPasswordAgainstAccount(
  password: string,
  account: Pick<StaffAccount, 'passwordHash' | 'salt'>
): Promise<boolean> {
  if (!account.passwordHash || !account.salt) {
    return false;
  }
  const exactHash = await hashSecret(password, account.salt);
  if (timingSafeEqual(exactHash, account.passwordHash)) {
    return true;
  }
  const trimmed = password.trim();
  if (trimmed !== password && trimmed.length > 0) {
    const trimmedHash = await hashSecret(trimmed, account.salt);
    if (timingSafeEqual(trimmedHash, account.passwordHash)) {
      return true;
    }
  }
  return false;
}

/**
 * Safely sanitizes stored staff accounts without deleting or resetting valid accounts.
 * Deduplicates by normalized email (preferring accounts that already have a configured hash)
 * and guarantees pre-registered default accounts exist if missing.
 */
export function sanitizeAndMergeStaffAccounts(
  rawStored: unknown,
  defaults: StaffAccount[]
): StaffAccount[] {
  const byEmail = new Map<string, StaffAccount>();

  if (Array.isArray(rawStored)) {
    for (const entry of rawStored) {
      if (!entry || typeof entry !== 'object') continue;
      const candidate = entry as Partial<StaffAccount>;
      const cleanEmail = normalizeEmail(String(candidate.email ?? ''));
      if (!cleanEmail) continue;

      const role: StaffRole = candidate.role === 'owner' ? 'owner' : 'staff';
      const passwordHash =
        typeof candidate.passwordHash === 'string' && candidate.passwordHash.trim().length > 0
          ? candidate.passwordHash.trim()
          : null;
      const salt =
        typeof candidate.salt === 'string' && candidate.salt.trim().length > 0
          ? candidate.salt.trim()
          : null;
      const hasValidHashPair = Boolean(passwordHash && salt);

      const sanitized: StaffAccount = {
        id:
          typeof candidate.id === 'string' && candidate.id.trim().length > 0
            ? candidate.id.trim()
            : `staff-${cleanEmail}`,
        name:
          typeof candidate.name === 'string' && candidate.name.trim().length > 0
            ? candidate.name.trim()
            : cleanEmail,
        email: cleanEmail,
        role,
        passwordHash: hasValidHashPair ? passwordHash : null,
        salt: hasValidHashPair ? salt : null,
        createdAt:
          typeof candidate.createdAt === 'string' && candidate.createdAt.trim().length > 0
            ? candidate.createdAt
            : 'Registered Account',
        recoveryKeyHash:
          typeof candidate.recoveryKeyHash === 'string' && candidate.recoveryKeyHash.trim()
            ? candidate.recoveryKeyHash.trim()
            : null,
        recoveryKeySalt:
          typeof candidate.recoveryKeySalt === 'string' && candidate.recoveryKeySalt.trim()
            ? candidate.recoveryKeySalt.trim()
            : null,
        resetCodeHash:
          typeof candidate.resetCodeHash === 'string' && candidate.resetCodeHash.trim()
            ? candidate.resetCodeHash.trim()
            : null,
        resetCodeSalt:
          typeof candidate.resetCodeSalt === 'string' && candidate.resetCodeSalt.trim()
            ? candidate.resetCodeSalt.trim()
            : null,
        resetCodeExpiresAt:
          typeof candidate.resetCodeExpiresAt === 'number' &&
          Number.isFinite(candidate.resetCodeExpiresAt)
            ? candidate.resetCodeExpiresAt
            : null,
        updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : undefined,
      };

      const existing = byEmail.get(cleanEmail);
      if (!existing || (!existing.passwordHash && sanitized.passwordHash)) {
        byEmail.set(cleanEmail, sanitized);
      }
    }
  }

  for (const def of defaults) {
    const cleanEmail = normalizeEmail(def.email);
    if (!byEmail.has(cleanEmail)) {
      byEmail.set(cleanEmail, { ...def, email: cleanEmail });
    }
  }

  return Array.from(byEmail.values());
}

export function getAccountEmailStatus(
  accounts: StaffAccount[],
  email: string,
  expectedRole?: StaffRole
): StaffEmailStatus {
  const normalized = normalizeEmail(email);
  if (!normalized) return 'not_found';
  const account = accounts.find((acc) => normalizeEmail(acc.email) === normalized);
  if (!account) return 'not_found';
  if (expectedRole && account.role !== expectedRole) {
    return 'wrong_role';
  }
  return account.passwordHash && account.salt ? 'ready' : 'needs_setup';
}

export function createSessionForAccount(
  account: StaffAccount,
  now = Date.now()
): StaffSession {
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    role: account.role,
    sessionToken: generateSessionToken(),
    passwordVersion: account.salt || '',
    issuedAt: now,
    expiresAt: now + SESSION_DURATION_MS,
  };
}

export function validateSessionAgainstAccounts(
  session: StaffSession | null,
  accounts: StaffAccount[],
  now = Date.now()
): StaffSession | null {
  if (!session) return null;
  if (
    typeof session.id !== 'string' ||
    typeof session.email !== 'string' ||
    (session.role !== 'owner' && session.role !== 'staff') ||
    typeof session.sessionToken !== 'string' ||
    !session.sessionToken ||
    typeof session.expiresAt !== 'number' ||
    session.expiresAt <= now
  ) {
    return null;
  }

  const account = accounts.find((acc) => acc.id === session.id);
  if (!account || !account.passwordHash || !account.salt) {
    return null;
  }
  // Automatically invalidate existing sessions if password was rotated/reset
  if (session.passwordVersion !== account.salt) {
    return null;
  }

  return {
    ...session,
    name: account.name,
    email: account.email,
    role: account.role,
  };
}

export async function authenticatePortalLogin(params: {
  accounts: StaffAccount[];
  email: string;
  password: string;
  portalRole: StaffRole;
  now?: number;
}): Promise<{
  ok: boolean;
  error?: string;
  account?: StaffAccount;
  session?: StaffSession;
}> {
  const { accounts, email, password, portalRole, now = Date.now() } = params;
  const normalized = normalizeEmail(email);
  const invalidMsg =
    portalRole === 'owner'
      ? 'Invalid owner credentials. Please verify your owner email and password, or use Forgot Password.'
      : 'Invalid staff credentials. Please verify your staff email and password, or contact the Owner.';

  if (!normalized || !password) {
    return { ok: false, error: invalidMsg };
  }

  const account = accounts.find((acc) => normalizeEmail(acc.email) === normalized);
  if (!account) {
    return { ok: false, error: invalidMsg };
  }

  if (account.role !== portalRole) {
    if (portalRole === 'owner') {
      return {
        ok: false,
        error:
          'This email belongs to a Staff Coordinator account, not an Owner account. Please switch to the Staff Portal tab to sign in.',
      };
    }
    return {
      ok: false,
      error:
        'This email belongs to an Owner account. Please switch to the Owner Portal tab to sign in.',
    };
  }

  if (!account.passwordHash || !account.salt) {
    return {
      ok: false,
      error:
        'This account has not activated its password yet. Complete the First-Time Password Setup form below.',
    };
  }

  const matched = await verifyPasswordAgainstAccount(password, account);
  if (!matched) {
    return { ok: false, error: invalidMsg };
  }

  const session = createSessionForAccount(account, now);
  return { ok: true, account, session };
}

export async function activateInitialAccountPassword(params: {
  accounts: StaffAccount[];
  email: string;
  password: string;
  portalRole: StaffRole;
  now?: number;
}): Promise<{
  ok: boolean;
  error?: string;
  updatedAccount?: StaffAccount;
  session?: StaffSession;
  recoveryKey?: string;
}> {
  const { accounts, email, password, portalRole, now = Date.now() } = params;
  const normalized = normalizeEmail(email);

  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
    };
  }

  const account = accounts.find((acc) => normalizeEmail(acc.email) === normalized);
  if (!account) {
    return {
      ok: false,
      error: 'No registered account found for this email address.',
    };
  }
  if (account.role !== portalRole) {
    return {
      ok: false,
      error:
        portalRole === 'owner'
          ? 'This email is registered as Staff Coordinator. Please switch to the Staff Portal tab.'
          : 'This email is registered as Owner. Please switch to the Owner Portal tab.',
    };
  }
  if (account.passwordHash && account.salt) {
    return {
      ok: false,
      error: 'Password is already active for this account. Please sign in or use Forgot Password.',
    };
  }

  const salt = generateSalt();
  const passwordHash = await hashSecret(password, salt);

  let recoveryKey: string | undefined;
  let recoveryKeySalt: string | null = account.recoveryKeySalt ?? null;
  let recoveryKeyHash: string | null = account.recoveryKeyHash ?? null;

  if (account.role === 'owner' && !recoveryKeyHash) {
    recoveryKey = generateRecoveryKey();
    recoveryKeySalt = generateSalt();
    recoveryKeyHash = await hashSecret(normalizeCode(recoveryKey), recoveryKeySalt);
  }

  const updatedAccount: StaffAccount = {
    ...account,
    salt,
    passwordHash,
    recoveryKeySalt,
    recoveryKeyHash,
    updatedAt: new Date(now).toISOString(),
  };

  const session = createSessionForAccount(updatedAccount, now);
  return { ok: true, updatedAccount, session, recoveryKey };
}

export async function resetOwnerPasswordWithRecovery(params: {
  accounts: StaffAccount[];
  email: string;
  recoveryKey?: string;
  helplineVerification?: string;
  configuredHelpline: string;
  newPassword: string;
  now?: number;
}): Promise<{
  ok: boolean;
  error?: string;
  updatedAccount?: StaffAccount;
  newRecoveryKey?: string;
}> {
  const {
    accounts,
    email,
    recoveryKey,
    helplineVerification,
    configuredHelpline,
    newPassword,
    now = Date.now(),
  } = params;

  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      error: `New password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
    };
  }

  const normalized = normalizeEmail(email);
  const account = accounts.find(
    (acc) => normalizeEmail(acc.email) === normalized && acc.role === 'owner'
  );
  if (!account) {
    return {
      ok: false,
      error: 'No Owner account matches this email address.',
    };
  }

  const hasRecoveryKey = Boolean(account.recoveryKeyHash && account.recoveryKeySalt);

  if (hasRecoveryKey) {
    const cleanKey = normalizeCode(recoveryKey || '');
    if (!cleanKey) {
      return {
        ok: false,
        error: 'Please enter your Owner Recovery Key to reset your password.',
      };
    }
    const candidateHash = await hashSecret(cleanKey, account.recoveryKeySalt!);
    if (!timingSafeEqual(candidateHash, account.recoveryKeyHash!)) {
      return {
        ok: false,
        error: 'Invalid Owner Recovery Key. Password was not changed.',
      };
    }
  } else {
    // Legacy Owner account (activated prior to Recovery Key support): verify configured helpline digits
    const configuredDigits = configuredHelpline.replace(/[^\d]/g, '');
    const expectedLast5 = configuredDigits.slice(-5);
    const providedDigits = (helplineVerification || '').replace(/[^\d]/g, '');
    const matchesHelpline =
      providedDigits.length >= 5 &&
      (providedDigits === configuredDigits ||
        providedDigits.slice(-5) === expectedLast5);

    if (!matchesHelpline) {
      return {
        ok: false,
        error:
          'Helpline verification failed. Enter the last 5 digits (or full number) of the registered ANTIMA YATRE helpline.',
      };
    }
  }

  // Rotate password hash AND issue a fresh Owner Recovery Key (stored as salted hash)
  const salt = generateSalt();
  const passwordHash = await hashSecret(newPassword, salt);
  const newRecoveryKey = generateRecoveryKey();
  const recoveryKeySalt = generateSalt();
  const recoveryKeyHash = await hashSecret(normalizeCode(newRecoveryKey), recoveryKeySalt);

  const updatedAccount: StaffAccount = {
    ...account,
    salt,
    passwordHash,
    recoveryKeySalt,
    recoveryKeyHash,
    updatedAt: new Date(now).toISOString(),
  };

  return { ok: true, updatedAccount, newRecoveryKey };
}

export async function resetStaffPasswordWithResetCode(params: {
  accounts: StaffAccount[];
  email: string;
  resetCode: string;
  newPassword: string;
  now?: number;
}): Promise<{
  ok: boolean;
  error?: string;
  updatedAccount?: StaffAccount;
}> {
  const { accounts, email, resetCode, newPassword, now = Date.now() } = params;

  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      error: `New password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
    };
  }

  const normalized = normalizeEmail(email);
  const account = accounts.find(
    (acc) => normalizeEmail(acc.email) === normalized && acc.role === 'staff'
  );
  if (!account) {
    return {
      ok: false,
      error: 'No Staff Coordinator account matches this email address.',
    };
  }

  if (!account.resetCodeHash || !account.resetCodeSalt || !account.resetCodeExpiresAt) {
    return {
      ok: false,
      error:
        'No active reset code found for this staff account. Please ask the Owner to generate a one-time reset code in Manage Staff.',
    };
  }

  if (account.resetCodeExpiresAt <= now) {
    return {
      ok: false,
      error: 'This reset code has expired. Please ask the Owner to issue a new reset code.',
    };
  }

  const cleanCode = normalizeCode(resetCode);
  const candidateHash = await hashSecret(cleanCode, account.resetCodeSalt);
  if (!timingSafeEqual(candidateHash, account.resetCodeHash)) {
    return {
      ok: false,
      error: 'Invalid reset code. Please check the code provided by the Owner.',
    };
  }

  const salt = generateSalt();
  const passwordHash = await hashSecret(newPassword, salt);
  const updatedAccount: StaffAccount = {
    ...account,
    salt,
    passwordHash,
    // Single-use: immediately consume reset code
    resetCodeHash: null,
    resetCodeSalt: null,
    resetCodeExpiresAt: null,
    updatedAt: new Date(now).toISOString(),
  };

  return { ok: true, updatedAccount };
}
