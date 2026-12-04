import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type EnquiryStatus =
  | 'Pending Call'
  | 'Coordinator Assigned'
  | 'In Progress'
  | 'Completed';

type StaffRole = 'owner' | 'staff';

interface WhatsAppDeliveryResult {
  status: 'sent' | 'delivered' | 'read' | 'failed' | 'skipped';
  recipient: string;
  templateName: string;
  messageId?: string;
  error?: string;
  attemptedAt: string;
  updatedAt?: string;
  retryCount?: number;
}

interface OwnerNotificationRecord {
  id: string;
  enquiryId: string;
  source: 'quick_support' | 'service_booking';
  customerName: string;
  phone: string;
  requiredService: string;
  tradition: string;
  location: string;
  createdAt: string;
  whatsappConsent: boolean;
  read: boolean;
  ownerWhatsApp: WhatsAppDeliveryResult;
  customerWhatsApp: WhatsAppDeliveryResult;
}

interface EnquiryRecord {
  id: string;
  customerName: string;
  phone: string;
  requiredService: string;
  tradition: string;
  location: string;
  preferredDateTime?: string;
  notes?: string;
  status: EnquiryStatus;
  createdAt: string;
  completedAt?: string;
  notifications?: {
    ownerWhatsApp: WhatsAppDeliveryResult;
    customerWhatsApp: WhatsAppDeliveryResult;
  };
}

interface DeletedEnquiryRecord extends EnquiryRecord {
  completedAt: string;
  deletedAt: string;
  deletedBy: string;
}

interface AuditLogEntry {
  action: 'soft_delete' | 'restore' | 'permanent_delete';
  enquiryId: string;
  performedBy: string;
  timestamp: string;
}

const ALLOWED_STATUSES: readonly EnquiryStatus[] = [
  'Pending Call',
  'Coordinator Assigned',
  'In Progress',
  'Completed',
];

const COOKIE_NAME = 'antima_staff_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const SESSION_SECRET =
  process.env.STAFF_SESSION_SECRET && process.env.STAFF_SESSION_SECRET.length >= 16
    ? process.env.STAFF_SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

function cleanEnvValue(value: string | undefined): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function getAdminEmail(): string {
  return (cleanEnvValue(process.env.STAFF_ADMIN_EMAIL) || 'dhananjaya.m.r479@gmail.com').toLowerCase();
}

function getEnvPassword(): string {
  return cleanEnvValue(process.env.STAFF_ADMIN_PASSWORD);
}

interface OwnerAccount {
  username: string;
  email: string;
  passwordHash: { salt: string; hash: string };
  createdAt: string;
}

interface PasswordResetToken {
  tokenHash: string;
  expiresAt: number;
}

function getStaffEmail(): string {
  return cleanEnvValue(process.env.STAFF_COORDINATOR_EMAIL).toLowerCase();
}

function getStaffPassword(): string {
  return cleanEnvValue(process.env.STAFF_COORDINATOR_PASSWORD);
}

// Single Owner account (no default owner credentials; created only via one-time registration link)
let ownerAccount: OwnerAccount | null = null;
let ownerRegistrationToken: string | null =
  cleanEnvValue(process.env.OWNER_REGISTRATION_TOKEN) ||
  crypto.randomBytes(32).toString('hex');
let ownerPasswordReset: PasswordResetToken | null = null;
const PASSWORD_RESET_TTL_MS = 15 * 60 * 1000; // 15 minutes

// One-time first-run claimed scrypt hash for staff portal (used only when STAFF_ADMIN_PASSWORD env var is unset)
let claimedPasswordHash: { salt: string; hash: string } | null = null;

// Active server-side sessions (sessionId -> { email, username?, role, expiresAt })
const activeSessions = new Map<
  string,
  { email: string; username?: string; role: StaffRole; expiresAt: number }
>();

// Soft-deleted enquiries archive (owner-only) & audit log
const deletedEnquiriesStore: DeletedEnquiryRecord[] = [];
const enquiryAuditLog: AuditLogEntry[] = [];

// Owner real-time notifications store & SSE subscribers
const ownerNotificationsStore: OwnerNotificationRecord[] = [];
const ownerSseClients = new Set<Response>();
const retryingNotificationIds = new Set<string>();

const OWNER_WHATSAPP_NUMBER =
  cleanEnvValue(process.env.OWNER_WHATSAPP_NUMBER) || '+91 63605 58941';
const BUSINESS_CONTACT_NUMBER =
  cleanEnvValue(process.env.BUSINESS_CONTACT_NUMBER) || '+91 99459 96631';

function normalizeWhatsAppDigits(rawPhone: string): string {
  const digits = rawPhone.replace(/[^\d]/g, '');
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

async function sendMetaWhatsAppTemplate(params: {
  recipientRaw: string;
  templateName: string;
  bodyParameters: string[];
}): Promise<WhatsAppDeliveryResult> {
  const attemptedAt = formatTimestamp();
  const recipient = normalizeWhatsAppDigits(params.recipientRaw);
  const accessToken = cleanEnvValue(process.env.WHATSAPP_ACCESS_TOKEN);
  const phoneNumberId = cleanEnvValue(process.env.WHATSAPP_PHONE_NUMBER_ID);
  const graphApiBase =
    cleanEnvValue(process.env.WHATSAPP_GRAPH_API_BASE) ||
    'https://graph.facebook.com/v21.0';
  const languageCode = cleanEnvValue(process.env.WHATSAPP_TEMPLATE_LANG) || 'en';

  if (!recipient || recipient.length < 10) {
    return {
      status: 'failed',
      recipient: params.recipientRaw,
      templateName: params.templateName,
      error: 'Invalid recipient WhatsApp phone number.',
      attemptedAt,
    };
  }

  if (!accessToken || !phoneNumberId) {
    return {
      status: 'skipped',
      recipient,
      templateName: params.templateName,
      error: 'Meta WhatsApp Cloud API credentials (WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID) not configured.',
      attemptedAt,
    };
  }

  try {
    const response = await fetch(`${graphApiBase}/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: recipient,
        type: 'template',
        template: {
          name: params.templateName,
          language: { code: languageCode },
          components: [
            {
              type: 'body',
              parameters: params.bodyParameters.map((text) => ({
                type: 'text',
                text: String(text || 'N/A').slice(0, 200),
              })),
            },
          ],
        },
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };

    if (!response.ok) {
      return {
        status: 'failed',
        recipient,
        templateName: params.templateName,
        error: data.error?.message || `Meta WhatsApp API returned HTTP ${response.status}`,
        attemptedAt,
      };
    }

    return {
      status: 'sent',
      recipient,
      templateName: params.templateName,
      messageId: data.messages?.[0]?.id,
      attemptedAt,
    };
  } catch (err) {
    return {
      status: 'failed',
      recipient,
      templateName: params.templateName,
      error: err instanceof Error ? err.message : 'Network error contacting Meta WhatsApp Cloud API',
      attemptedAt,
    };
  }
}

function broadcastOwnerNotification(
  notification: OwnerNotificationRecord,
  eventName: 'new_enquiry' | 'notification_updated' = 'new_enquiry'
): void {
  const payload = `event: ${eventName}\ndata: ${JSON.stringify(notification)}\n\n`;
  for (const client of ownerSseClients) {
    try {
      client.write(payload);
    } catch {
      ownerSseClients.delete(client);
    }
  }
}

function formatTimestamp(date = new Date()): string {
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

// Basic per-IP rate limiting for login attempts
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_LOGIN_ATTEMPTS = 10;
const RATE_WINDOW_MS = 15 * 60 * 1000;

// Server-side enquiries store (never exposed to unauthenticated callers)
const enquiriesStore: EnquiryRecord[] = [
  {
    id: '#AY-2048',
    customerName: 'Raghavendra Rao',
    phone: '+91 98451 22310',
    requiredService: 'Freezer Box & South Indian Pandith Ji',
    tradition: 'South Indian',
    location: 'Jayanagar 4th Block',
    status: 'Pending Call',
    createdAt: 'Today, 10:15 AM',
  },
  {
    id: '#AY-2047',
    customerName: 'Meenakshi Sharma',
    phone: '+91 97390 44128',
    requiredService: 'Decorated Ambulance & Ghee Wood Cremation',
    tradition: 'North Indian',
    location: 'Whitefield',
    status: 'Coordinator Assigned',
    createdAt: 'Today, 09:40 AM',
  },
  {
    id: '#AY-2046',
    customerName: 'Suresh Kulkarni',
    phone: '+91 99001 87542',
    requiredService: 'Pallakki (ಪಲ್ಲಕ್ಕಿ) & Electric Cremation',
    tradition: 'South Indian',
    location: 'Malleswaram',
    status: 'In Progress',
    createdAt: 'Today, 08:20 AM',
  },
  {
    id: '#AY-2045',
    customerName: 'Ananya Deshpande',
    phone: '+91 98802 31094',
    requiredService: 'Complete Last-Rites Package',
    tradition: 'South Indian',
    location: 'Basavanagudi',
    status: 'In Progress',
    createdAt: 'Today, 06:50 AM',
  },
  {
    id: '#AY-2044',
    customerName: 'Vikramaditya Joshi',
    phone: '+91 96114 50922',
    requiredService: 'North Indian Pandith Ji & Pooja Items',
    tradition: 'North Indian',
    location: 'Indiranagar',
    status: 'Pending Call',
    createdAt: 'Today, 05:30 AM',
  },
  {
    id: '#AY-2043',
    customerName: 'Lakshmi Narayanan',
    phone: '+91 99860 11245',
    requiredService: 'Ambulance & Electric Cremation',
    tradition: 'South Indian',
    location: 'Banashankari 2nd Stage',
    status: 'Completed',
    createdAt: 'Yesterday, 09:15 PM',
    completedAt: 'Yesterday, 11:30 PM',
  },
];

function hashPasswordScrypt(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyScrypt(password: string, stored: { salt: string; hash: string }): boolean {
  const derived = crypto.scryptSync(password, stored.salt, 64);
  const expected = Buffer.from(stored.hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function constantTimeCompareStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function isAdminConfigured(): boolean {
  return Boolean(getEnvPassword() || claimedPasswordHash);
}

function verifyStaffCredentials(
  email: string,
  password: string
): { email: string; role: StaffRole } | null {
  const normalizedEmail = email.trim().toLowerCase();
  const adminEmail = getAdminEmail();

  if (constantTimeCompareStrings(normalizedEmail, adminEmail)) {
    const envPass = getEnvPassword();
    if (envPass && constantTimeCompareStrings(password, envPass)) {
      return { email: adminEmail, role: 'staff' };
    }
    if (!envPass && claimedPasswordHash && verifyScrypt(password, claimedPasswordHash)) {
      return { email: adminEmail, role: 'staff' };
    }
    return null;
  }

  const staffEmail = getStaffEmail();
  const staffPass = getStaffPassword();
  if (
    staffEmail &&
    staffPass &&
    constantTimeCompareStrings(normalizedEmail, staffEmail) &&
    constantTimeCompareStrings(password, staffPass)
  ) {
    return { email: staffEmail, role: 'staff' };
  }

  return null;
}

function verifyOwnerCredentials(
  identifier: string,
  password: string
): OwnerAccount | null {
  if (!ownerAccount) return null;
  const normalized = identifier.trim().toLowerCase();
  const matchesEmail = constantTimeCompareStrings(normalized, ownerAccount.email);
  const matchesUsername = constantTimeCompareStrings(
    normalized,
    ownerAccount.username.toLowerCase()
  );
  if (!matchesEmail && !matchesUsername) {
    return null;
  }
  if (!verifyScrypt(password, ownerAccount.passwordHash)) {
    return null;
  }
  return ownerAccount;
}

function signSessionId(sessionId: string): string {
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(sessionId)
    .digest('base64url');
  return `${sessionId}.${sig}`;
}

function verifySignedToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [sessionId, sig] = parts;
  if (!sessionId || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(sessionId)
    .digest('base64url');
  if (!constantTimeCompareStrings(sig, expectedSig)) return null;
  return sessionId;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

function createStaffSession(email: string, role: StaffRole, username?: string): string {
  const sessionId = crypto.randomBytes(24).toString('base64url');
  activeSessions.set(sessionId, {
    email,
    username,
    role,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return signSessionId(sessionId);
}

function setSessionCookie(res: Response, signedToken: string): void {
  const maxAgeSeconds = Math.floor(SESSION_TTL_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(
      signedToken
    )}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function getAuthenticatedSession(
  req: Request
): { sessionId: string; email: string; username?: string; role: StaffRole; viaCookie: boolean } | null {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  let viaCookie = false;

  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[COOKIE_NAME]) {
      token = cookies[COOKIE_NAME];
      viaCookie = true;
    }
  }

  if (!token) return null;
  const sessionId = verifySignedToken(token);
  if (!sessionId) return null;

  const session = activeSessions.get(sessionId);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    activeSessions.delete(sessionId);
    return null;
  }
  return {
    sessionId,
    email: session.email,
    username: session.username,
    role: session.role,
    viaCookie,
  };
}

function verifySameOriginOrHeader(req: Request): boolean {
  const xRequestedWith = req.headers['x-requested-with'];
  if (typeof xRequestedWith === 'string' && xRequestedWith.toLowerCase() === 'xmlhttprequest') {
    return true;
  }
  const origin = req.headers.origin;
  if (!origin) return false;
  const expectedHost = (
    (req.headers['x-forwarded-host'] as string | undefined) ||
    req.headers.host ||
    ''
  )
    .split(',')[0]
    .trim()
    .toLowerCase();
  try {
    const originHost = new URL(origin).host.toLowerCase();
    return Boolean(expectedHost) && originHost === expectedHost;
  } catch {
    return false;
  }
}

function requireStaffAuth(req: Request, res: Response, next: NextFunction): void {
  const session = getAuthenticatedSession(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());
  if (session.viaCookie && isMutation && !verifySameOriginOrHeader(req)) {
    res.status(403).json({ error: 'Invalid request origin' });
    return;
  }
  next();
}

function requireOwnerAuth(req: Request, res: Response, next: NextFunction): void {
  const session = getAuthenticatedSession(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());
  if (session.viaCookie && isMutation && !verifySameOriginOrHeader(req)) {
    res.status(403).json({ error: 'Invalid request origin' });
    return;
  }
  if (session.role !== 'owner') {
    res.status(403).json({ error: 'Owner permission required for this action.' });
    return;
  }
  next();
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    return true;
  }
  return entry.count < MAX_LOGIN_ATTEMPTS;
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearFailedAttempts(ip: string): void {
  loginAttempts.delete(ip);
}

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));

  // Public API: submit a family service enquiry (no login required)
  // Always saves the enquiry even if WhatsApp delivery fails.
  app.post('/api/enquiries', async (req: Request, res: Response) => {
    const customerName = sanitizeText(req.body?.customerName, 120);
    const phone = sanitizeText(req.body?.phone, 40);
    const requiredService = sanitizeText(req.body?.requiredService, 160) || 'Complete Last-Rites Package';
    const tradition = sanitizeText(req.body?.tradition, 80) || 'South Indian';
    const location = sanitizeText(req.body?.location, 160) || 'Bengaluru';
    const preferredDateTime = sanitizeText(req.body?.preferredDateTime, 80) || undefined;
    const notes = sanitizeText(req.body?.notes, 1000) || undefined;
    const source: 'quick_support' | 'service_booking' =
      req.body?.source === 'quick_support' ? 'quick_support' : 'service_booking';
    const whatsappConsent = req.body?.whatsappConsent !== false;

    if (!customerName || !phone) {
      res.status(400).json({ error: 'Customer name and phone number are required.' });
      return;
    }

    const allEnquiries = [...enquiriesStore, ...deletedEnquiriesStore];
    const maxNum = allEnquiries.reduce((acc, item) => {
      const match = item.id.match(/\d+/);
      const num = match ? parseInt(match[0], 10) : 2048;
      return Math.max(acc, num);
    }, 2048);

    const createdAt = formatTimestamp();
    const created: EnquiryRecord = {
      id: `#AY-${maxNum + 1}`,
      customerName,
      phone,
      requiredService,
      tradition,
      location,
      preferredDateTime,
      notes,
      status: 'Pending Call',
      createdAt,
    };

    // Save enquiry first so it is never lost if WhatsApp fails
    enquiriesStore.unshift(created);

    const ownerTemplate =
      cleanEnvValue(process.env.WHATSAPP_OWNER_TEMPLATE_NAME) || 'owner_new_enquiry_alert';
    const customerTemplate =
      cleanEnvValue(process.env.WHATSAPP_CUSTOMER_TEMPLATE_NAME) ||
      'customer_enquiry_acknowledgement';

    const ownerWhatsAppPromise = sendMetaWhatsAppTemplate({
      recipientRaw: OWNER_WHATSAPP_NUMBER,
      templateName: ownerTemplate,
      bodyParameters: [
        created.id,
        created.customerName,
        created.phone,
        created.tradition,
        created.location,
        created.createdAt,
      ],
    });

    const customerWhatsAppPromise: Promise<WhatsAppDeliveryResult> = whatsappConsent
      ? sendMetaWhatsAppTemplate({
          recipientRaw: created.phone,
          templateName: customerTemplate,
          bodyParameters: [
            created.customerName,
            created.id,
            created.requiredService,
            BUSINESS_CONTACT_NUMBER,
          ],
        })
      : Promise.resolve({
          status: 'skipped',
          recipient: normalizeWhatsAppDigits(created.phone),
          templateName: customerTemplate,
          error: 'Customer did not opt in to WhatsApp acknowledgement.',
          attemptedAt: createdAt,
        });

    const [ownerWhatsApp, customerWhatsApp] = await Promise.all([
      ownerWhatsAppPromise,
      customerWhatsAppPromise,
    ]);

    created.notifications = { ownerWhatsApp, customerWhatsApp };

    const ownerNotification: OwnerNotificationRecord = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      enquiryId: created.id,
      source,
      customerName: created.customerName,
      phone: created.phone,
      requiredService: created.requiredService,
      tradition: created.tradition,
      location: created.location,
      createdAt,
      whatsappConsent,
      read: false,
      ownerWhatsApp,
      customerWhatsApp,
    };
    ownerNotificationsStore.unshift(ownerNotification);
    broadcastOwnerNotification(ownerNotification, 'new_enquiry');

    res.status(201).json({
      id: created.id,
      requiredService: created.requiredService,
      businessContactNumber: BUSINESS_CONTACT_NUMBER,
      createdAt: created.createdAt,
      notifications: {
        ownerWhatsApp,
        customerWhatsApp,
      },
    });
  });

  // Meta WhatsApp Cloud API Webhook: verification handshake
  app.get('/api/webhooks/whatsapp', (req: Request, res: Response) => {
    const mode = sanitizeText(req.query['hub.mode'], 40);
    const verifyToken = sanitizeText(req.query['hub.verify_token'], 256);
    const challenge = sanitizeText(req.query['hub.challenge'], 256);
    const expectedToken =
      cleanEnvValue(process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) || 'pitru_moksha_wa_verify';

    if (mode === 'subscribe' && constantTimeCompareStrings(verifyToken, expectedToken)) {
      res.status(200).send(challenge);
      return;
    }
    res.sendStatus(403);
  });

  // Meta WhatsApp Cloud API Webhook: delivery status tracking (sent, delivered, read, failed)
  app.post('/api/webhooks/whatsapp', (req: Request, res: Response) => {
    const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
    const updatedAt = formatTimestamp();

    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const statuses = Array.isArray(change?.value?.statuses) ? change.value.statuses : [];
        for (const st of statuses) {
          const messageId = typeof st?.id === 'string' ? st.id : '';
          const statusVal = typeof st?.status === 'string' ? st.status : '';
          if (!messageId || !['sent', 'delivered', 'read', 'failed'].includes(statusVal)) {
            continue;
          }
          const nextStatus = statusVal as WhatsAppDeliveryResult['status'];
          const errMsg =
            Array.isArray(st?.errors) && st.errors[0]?.message
              ? String(st.errors[0].message)
              : undefined;

          for (const notif of ownerNotificationsStore) {
            let changed = false;
            if (notif.ownerWhatsApp.messageId === messageId) {
              notif.ownerWhatsApp.status = nextStatus;
              notif.ownerWhatsApp.updatedAt = updatedAt;
              if (errMsg) notif.ownerWhatsApp.error = errMsg;
              changed = true;
            }
            if (notif.customerWhatsApp.messageId === messageId) {
              notif.customerWhatsApp.status = nextStatus;
              notif.customerWhatsApp.updatedAt = updatedAt;
              if (errMsg) notif.customerWhatsApp.error = errMsg;
              changed = true;
            }
            if (changed) {
              broadcastOwnerNotification(notif, 'notification_updated');
            }
          }
        }
      }
    }

    res.status(200).json({ received: true });
  });

  // Staff Auth API: status check (does not leak secrets)
  app.get('/api/admin/status', (req: Request, res: Response) => {
    const session = getAuthenticatedSession(req);
    res.json({
      configured: isAdminConfigured(),
      ownerRegistered: Boolean(ownerAccount),
      authenticated: Boolean(session),
      email: session ? session.email : null,
      username: session?.username || null,
      role: session ? session.role : null,
      adminEmailHint: getAdminEmail(),
    });
  });

  // Owner Auth API: check one-time registration link status
  app.get('/api/owner/registration-status', (req: Request, res: Response) => {
    const token = sanitizeText(req.query.token, 256);
    const registered = Boolean(ownerAccount);
    const tokenValid =
      !registered &&
      Boolean(token && ownerRegistrationToken && constantTimeCompareStrings(token, ownerRegistrationToken));
    res.json({
      registered,
      registrationEnabled: !registered,
      tokenValid,
    });
  });

  // Owner Auth API: one-time first-run Owner registration (permanently disabled after first account)
  app.post('/api/owner/register', (req: Request, res: Response) => {
    if (ownerAccount || !ownerRegistrationToken) {
      res.status(403).json({
        error: 'Owner registration is permanently disabled. An owner account already exists.',
      });
      return;
    }

    const token = sanitizeText(req.body?.token, 256);
    if (!token || !constantTimeCompareStrings(token, ownerRegistrationToken)) {
      res.status(403).json({ error: 'Invalid or expired one-time registration link.' });
      return;
    }

    const username = sanitizeText(req.body?.username, 40);
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!/^[a-zA-Z0-9._-]{3,40}$/.test(username)) {
      res.status(400).json({
        error: 'Username must be 3-40 characters (letters, numbers, dots, underscores, or hyphens).',
      });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    ownerAccount = {
      username,
      email,
      passwordHash: hashPasswordScrypt(password),
      createdAt: formatTimestamp(),
    };
    // Permanently invalidate one-time registration token
    ownerRegistrationToken = null;

    const sessionToken = createStaffSession(ownerAccount.email, 'owner', ownerAccount.username);
    setSessionCookie(res, sessionToken);

    res.status(201).json({
      authenticated: true,
      email: ownerAccount.email,
      username: ownerAccount.username,
      role: 'owner' as StaffRole,
      token: sessionToken,
    });
  });

  // Owner Auth API: separate Owner login (supports email or username)
  app.post('/api/owner/login', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip)) {
      res.status(429).json({
        error: 'Too many sign-in attempts. Please wait 15 minutes and try again.',
      });
      return;
    }

    if (!ownerAccount) {
      res.status(400).json({
        error: 'No owner account has been registered yet. Use the one-time setup link.',
      });
      return;
    }

    const identifier = sanitizeText(req.body?.identifier || req.body?.email, 120);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    const verified = identifier && password ? verifyOwnerCredentials(identifier, password) : null;
    if (!verified) {
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'Invalid owner credentials.' });
      return;
    }

    clearFailedAttempts(ip);
    const sessionToken = createStaffSession(verified.email, 'owner', verified.username);
    setSessionCookie(res, sessionToken);

    res.json({
      authenticated: true,
      email: verified.email,
      username: verified.username,
      role: 'owner' as StaffRole,
      token: sessionToken,
    });
  });

  // Owner Auth API: forgot password (generates time-limited one-time reset token)
  app.post('/api/owner/forgot-password', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip)) {
      res.status(429).json({
        error: 'Too many requests. Please wait 15 minutes and try again.',
      });
      return;
    }

    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    if (!email) {
      res.status(400).json({ error: 'Please enter your registered owner email.' });
      return;
    }

    if (ownerAccount && constantTimeCompareStrings(email, ownerAccount.email)) {
      const rawResetToken = crypto.randomBytes(24).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawResetToken, 'utf8').digest('hex');
      ownerPasswordReset = {
        tokenHash,
        expiresAt: Date.now() + PASSWORD_RESET_TTL_MS,
      };
      console.log(
        `[OWNER PASSWORD RESET] One-time reset token for ${ownerAccount.email} (valid 15m): ${rawResetToken}`
      );
    }

    res.json({
      ok: true,
      message:
        'If the email matches the registered owner account, a one-time password reset token has been generated on the server.',
    });
  });

  // Owner Auth API: complete password reset
  app.post('/api/owner/reset-password', (req: Request, res: Response) => {
    if (!ownerAccount || !ownerPasswordReset) {
      res.status(400).json({ error: 'Invalid or expired password reset token.' });
      return;
    }

    if (Date.now() > ownerPasswordReset.expiresAt) {
      ownerPasswordReset = null;
      res.status(400).json({ error: 'Password reset token has expired. Please request a new one.' });
      return;
    }

    const token = sanitizeText(req.body?.token, 256);
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!token) {
      res.status(400).json({ error: 'Reset token is required.' });
      return;
    }

    const candidateHash = crypto.createHash('sha256').update(token, 'utf8').digest('hex');
    if (!constantTimeCompareStrings(candidateHash, ownerPasswordReset.tokenHash)) {
      res.status(400).json({ error: 'Invalid or expired password reset token.' });
      return;
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
      return;
    }

    ownerAccount.passwordHash = hashPasswordScrypt(newPassword);
    ownerPasswordReset = null;

    // Revoke all existing owner sessions after password reset
    for (const [sid, sess] of activeSessions.entries()) {
      if (sess.role === 'owner') {
        activeSessions.delete(sid);
      }
    }

    res.json({ ok: true, message: 'Owner password has been updated. Please sign in.' });
  });

  // Owner Auth API: logout
  app.post('/api/owner/logout', (req: Request, res: Response) => {
    const session = getAuthenticatedSession(req);
    if (session?.viaCookie && !verifySameOriginOrHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin' });
      return;
    }
    if (session) {
      activeSessions.delete(session.sessionId);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // Owner-only API: Owner Dashboard summary
  app.get('/api/owner/dashboard', requireOwnerAuth, (_req: Request, res: Response) => {
    res.json({
      owner: ownerAccount
        ? { username: ownerAccount.username, email: ownerAccount.email }
        : null,
      activeEnquiriesCount: enquiriesStore.length,
      deletedEnquiriesCount: deletedEnquiriesStore.length,
      unreadNotificationsCount: ownerNotificationsStore.filter((n) => !n.read).length,
    });
  });

  // Owner-only API: list notifications & unread count
  app.get('/api/owner/notifications', requireOwnerAuth, (_req: Request, res: Response) => {
    res.json({
      notifications: ownerNotificationsStore,
      unreadCount: ownerNotificationsStore.filter((n) => !n.read).length,
    });
  });

  // Owner-only API: real-time SSE stream for instant new-enquiry notifications
  app.get('/api/owner/notifications/stream', requireOwnerAuth, (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

    ownerSseClients.add(res);
    const keepAlive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepAlive);
        ownerSseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      ownerSseClients.delete(res);
    });
  });

  // Owner-only API: mark a notification as read
  app.post('/api/owner/notifications/:id/read', requireOwnerAuth, (req: Request, res: Response) => {
    const target = ownerNotificationsStore.find((n) => n.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    target.read = true;
    res.json({
      notification: target,
      unreadCount: ownerNotificationsStore.filter((n) => !n.read).length,
    });
  });

  // Owner-only API: mark all notifications as read
  app.post('/api/owner/notifications/read-all', requireOwnerAuth, (_req: Request, res: Response) => {
    for (const item of ownerNotificationsStore) {
      item.read = true;
    }
    res.json({ ok: true, unreadCount: 0 });
  });

  // Owner-only API: safely retry failed WhatsApp notifications without creating duplicates
  app.post('/api/owner/notifications/:id/retry', requireOwnerAuth, async (req: Request, res: Response) => {
    const notifId = req.params.id || '';
    const target = ownerNotificationsStore.find((n) => n.id === notifId);
    if (!target) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }

    if (retryingNotificationIds.has(notifId)) {
      res.status(409).json({ error: 'Retry already in progress for this notification.' });
      return;
    }

    const needsOwnerRetry = target.ownerWhatsApp.status === 'failed';
    const needsCustomerRetry =
      target.whatsappConsent && target.customerWhatsApp.status === 'failed';

    if (!needsOwnerRetry && !needsCustomerRetry) {
      res.status(400).json({ error: 'No failed WhatsApp notifications to retry.' });
      return;
    }

    retryingNotificationIds.add(notifId);
    try {
      const ownerTemplate =
        cleanEnvValue(process.env.WHATSAPP_OWNER_TEMPLATE_NAME) || 'owner_new_enquiry_alert';
      const customerTemplate =
        cleanEnvValue(process.env.WHATSAPP_CUSTOMER_TEMPLATE_NAME) ||
        'customer_enquiry_acknowledgement';

      if (needsOwnerRetry) {
        const retryResult = await sendMetaWhatsAppTemplate({
          recipientRaw: OWNER_WHATSAPP_NUMBER,
          templateName: ownerTemplate,
          bodyParameters: [
            target.enquiryId,
            target.customerName,
            target.phone,
            target.tradition,
            target.location,
            target.createdAt,
          ],
        });
        target.ownerWhatsApp = {
          ...retryResult,
          retryCount: (target.ownerWhatsApp.retryCount || 0) + 1,
        };
      }

      if (needsCustomerRetry) {
        const retryResult = await sendMetaWhatsAppTemplate({
          recipientRaw: target.phone,
          templateName: customerTemplate,
          bodyParameters: [
            target.customerName,
            target.enquiryId,
            target.requiredService,
            BUSINESS_CONTACT_NUMBER,
          ],
        });
        target.customerWhatsApp = {
          ...retryResult,
          retryCount: (target.customerWhatsApp.retryCount || 0) + 1,
        };
      }

      broadcastOwnerNotification(target, 'notification_updated');
      res.json({ notification: target });
    } finally {
      retryingNotificationIds.delete(notifId);
    }
  });

  // Staff Auth API: one-time first-run password setup (locked once env var or claimed hash exists)
  app.post('/api/admin/setup', (req: Request, res: Response) => {
    if (isAdminConfigured()) {
      res.status(409).json({ error: 'Staff credentials are already configured.' });
      return;
    }

    const adminEmail = getAdminEmail();
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!constantTimeCompareStrings(email, adminEmail)) {
      res.status(400).json({ error: `Authorized staff email must be ${adminEmail}.` });
      return;
    }

    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    claimedPasswordHash = hashPasswordScrypt(password);
    const token = createStaffSession(adminEmail, 'staff');
    setSessionCookie(res, token);

    res.status(201).json({
      authenticated: true,
      email: adminEmail,
      role: 'staff' as StaffRole,
      token,
    });
  });

  // Staff Auth API: login
  app.post('/api/admin/login', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip)) {
      res.status(429).json({
        error: 'Too many sign-in attempts. Please wait 15 minutes and try again.',
      });
      return;
    }

    if (!isAdminConfigured()) {
      res.status(400).json({ error: 'Staff password has not been configured yet.' });
      return;
    }

    const email = sanitizeText(req.body?.email, 120);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    const verified = email && password ? verifyStaffCredentials(email, password) : null;
    if (!verified) {
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'Invalid staff email or password.' });
      return;
    }

    clearFailedAttempts(ip);
    const token = createStaffSession(verified.email, verified.role);
    setSessionCookie(res, token);

    res.json({
      authenticated: true,
      email: verified.email,
      role: verified.role,
      token,
    });
  });

  // Staff Auth API: logout
  app.post('/api/admin/logout', (req: Request, res: Response) => {
    const session = getAuthenticatedSession(req);
    if (session?.viaCookie && !verifySameOriginOrHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin' });
      return;
    }
    if (session) {
      activeSessions.delete(session.sessionId);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // Protected Staff API: list family enquiries
  app.get('/api/admin/enquiries', requireStaffAuth, (_req: Request, res: Response) => {
    res.json({ enquiries: enquiriesStore });
  });

  // Protected Staff API: update enquiry status
  app.patch('/api/admin/enquiries/:id', requireStaffAuth, (req: Request, res: Response) => {
    const enquiryId = req.params.id || '';
    const nextStatus = req.body?.status;

    if (!ALLOWED_STATUSES.includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid status value.' });
      return;
    }

    const target = enquiriesStore.find((item) => item.id === enquiryId);
    if (!target) {
      res.status(404).json({ error: 'Enquiry not found.' });
      return;
    }

    target.status = nextStatus;
    if (nextStatus === 'Completed') {
      target.completedAt = formatTimestamp();
    } else {
      delete target.completedAt;
    }
    res.json({ enquiry: target });
  });

  // Owner-only API: soft-delete a Completed enquiry (no WhatsApp notifications triggered)
  app.delete('/api/admin/enquiries/:id', requireOwnerAuth, (req: Request, res: Response) => {
    const session = getAuthenticatedSession(req)!;
    const enquiryId = req.params.id || '';

    const alreadyDeleted = deletedEnquiriesStore.find((item) => item.id === enquiryId);
    if (alreadyDeleted) {
      res.status(409).json({ error: 'Enquiry has already been deleted.' });
      return;
    }

    const idx = enquiriesStore.findIndex((item) => item.id === enquiryId);
    if (idx === -1) {
      res.status(404).json({ error: 'Enquiry not found.' });
      return;
    }

    const target = enquiriesStore[idx];
    if (target.status !== 'Completed') {
      res.status(400).json({
        error: `Only Completed enquiries can be deleted. Current status is "${target.status}".`,
      });
      return;
    }

    enquiriesStore.splice(idx, 1);
    const deletedAt = formatTimestamp();
    const deletedRecord: DeletedEnquiryRecord = {
      ...target,
      completedAt: target.completedAt || deletedAt,
      deletedAt,
      deletedBy: session.email,
    };
    deletedEnquiriesStore.unshift(deletedRecord);

    enquiryAuditLog.unshift({
      action: 'soft_delete',
      enquiryId: target.id,
      performedBy: session.email,
      timestamp: deletedAt,
    });

    res.json({ deleted: deletedRecord });
  });

  // Owner-only API: list soft-deleted enquiries
  app.get('/api/admin/deleted-enquiries', requireOwnerAuth, (_req: Request, res: Response) => {
    res.json({ deletedEnquiries: deletedEnquiriesStore });
  });

  // Owner-only API: restore a soft-deleted enquiry back to active enquiries
  app.post('/api/admin/deleted-enquiries/:id/restore', requireOwnerAuth, (req: Request, res: Response) => {
    const session = getAuthenticatedSession(req)!;
    const enquiryId = req.params.id || '';

    const idx = deletedEnquiriesStore.findIndex((item) => item.id === enquiryId);
    if (idx === -1) {
      res.status(404).json({ error: 'Deleted enquiry not found.' });
      return;
    }

    const [archived] = deletedEnquiriesStore.splice(idx, 1);
    const { deletedAt: _d, deletedBy: _b, ...restoredRecord } = archived;
    enquiriesStore.unshift(restoredRecord);

    enquiryAuditLog.unshift({
      action: 'restore',
      enquiryId: restoredRecord.id,
      performedBy: session.email,
      timestamp: formatTimestamp(),
    });

    res.json({ enquiry: restoredRecord });
  });

  // Owner-only API: permanently delete an archived enquiry
  app.delete('/api/admin/deleted-enquiries/:id/permanent', requireOwnerAuth, (req: Request, res: Response) => {
    const session = getAuthenticatedSession(req)!;
    const enquiryId = req.params.id || '';

    const idx = deletedEnquiriesStore.findIndex((item) => item.id === enquiryId);
    if (idx === -1) {
      res.status(404).json({ error: 'Deleted enquiry not found.' });
      return;
    }

    const [removed] = deletedEnquiriesStore.splice(idx, 1);
    enquiryAuditLog.unshift({
      action: 'permanent_delete',
      enquiryId: removed.id,
      performedBy: session.email,
      timestamp: formatTimestamp(),
    });

    res.json({ permanentlyDeletedId: removed.id });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ANTIMA YATRE server running on http://0.0.0.0:${PORT}`);
    if (!ownerAccount && ownerRegistrationToken) {
      console.log(
        `[OWNER ONE-TIME REGISTRATION LINK] http://localhost:${PORT}/owner/register?token=${ownerRegistrationToken}`
      );
    }
  });
}

startServer();
