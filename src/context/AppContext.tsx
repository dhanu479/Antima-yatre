import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  INITIAL_CONTACT,
  INITIAL_GALLERY,
  INITIAL_SERVICES,
} from '../data/initialData';
import {
  ContactSettings,
  EnquiryItem,
  EnquiryStatus,
  GalleryItem,
  Language,
  PageRoute,
  ServiceItem,
  StaffAccount,
  StaffRole,
  StaffSession,
} from '../types/antima';
import {
  MIN_PASSWORD_LENGTH,
  STAFF_RESET_CODE_TTL_MS,
  StaffEmailStatus,
  activateInitialAccountPassword,
  authenticatePortalLogin,
  generateOneTimeResetCode,
  generateRecoveryKey,
  generateSalt,
  getAccountEmailStatus,
  hashSecret,
  normalizeCode,
  normalizeEmail,
  resetOwnerPasswordWithRecovery,
  resetStaffPasswordWithResetCode,
  sanitizeAndMergeStaffAccounts,
  validateSessionAgainstAccounts,
} from '../utils/auth';

export type { StaffEmailStatus };

export interface EnquiryInput {
  customerName: string;
  phone: string;
  requiredService: string;
  tradition: string;
  location: string;
  preferredDateTime?: string;
  notes?: string;
}

interface AppContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  route: PageRoute;
  navigate: (route: PageRoute, options?: { anchor?: string; serviceName?: string }) => void;
  preselectedService: string | null;
  setPreselectedService: (service: string | null) => void;
  services: ServiceItem[];
  updateServiceDescription: (serviceId: string, enDescription: string, knDescription?: string) => void;
  gallery: GalleryItem[];
  addGalleryItem: (item: Omit<GalleryItem, 'id'>) => void;
  removeGalleryItem: (id: string) => void;
  enquiries: EnquiryItem[];
  addEnquiry: (input: EnquiryInput) => { enquiry: EnquiryItem; whatsappUrl: string };
  updateEnquiryStatus: (id: string, status: EnquiryStatus) => void;
  contact: ContactSettings;
  updateContact: (next: ContactSettings) => void;
  staffAccounts: StaffAccount[];
  currentStaff: StaffSession | null;
  checkStaffEmailStatus: (email: string, expectedRole?: StaffRole) => StaffEmailStatus;
  hasOwnerRecoveryKey: (email: string) => boolean;
  setupStaffPassword: (
    email: string,
    password: string,
    portalRole: StaffRole
  ) => Promise<{ ok: boolean; error?: string; recoveryKey?: string }>;
  loginStaff: (
    email: string,
    password: string,
    portalRole: StaffRole
  ) => Promise<{ ok: boolean; error?: string }>;
  recoverOwnerPassword: (input: {
    email: string;
    recoveryKey?: string;
    helplineVerification?: string;
    newPassword: string;
  }) => Promise<{ ok: boolean; error?: string; newRecoveryKey?: string }>;
  recoverStaffPassword: (input: {
    email: string;
    resetCode: string;
    newPassword: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  logoutStaff: () => void;
  addStaffAccount: (input: {
    name: string;
    email: string;
    role: StaffRole;
    password?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  resetStaffPassword: (
    accountId: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  issueStaffResetCode: (
    accountId: string
  ) => Promise<{ ok: boolean; error?: string; resetCode?: string; expiresAt?: number }>;
  regenerateOwnerRecoveryKey: () => Promise<{
    ok: boolean;
    error?: string;
    recoveryKey?: string;
  }>;
  removeStaffAccount: (accountId: string) => { ok: boolean; error?: string };
}

const STORAGE_KEYS = {
  lang: 'antima_yatre_lang_v1',
  services: 'antima_yatre_services_v1',
  gallery: 'antima_yatre_gallery_v1',
  enquiries: 'antima_yatre_enquiries_v1',
  contact: 'antima_yatre_contact_v1',
  staffAccounts: 'antima_yatre_staff_accounts_v1',
  staffSession: 'antima_yatre_staff_session_v1',
};

const DEFAULT_ENQUIRIES: EnquiryItem[] = [
  {
    id: '#AY-2045',
    customerName: 'Raghavendra Rao',
    phone: '+91 98450 21490',
    requiredService: 'Complete Last-Rites Package',
    tradition: 'South Indian',
    location: 'Jayanagar 4th Block, Bengaluru',
    preferredDateTime: '2025-05-12T08:30',
    notes: 'Kannada-speaking Smartha Purohit and floral Pallakki requested.',
    status: 'Pending Call',
    createdAt: 'Today, 07:45 AM',
  },
  {
    id: '#AY-2044',
    customerName: 'Ananya Sharma',
    phone: '+91 99001 64812',
    requiredService: 'North Indian Pandith Ji',
    tradition: 'North Indian',
    location: 'Whitefield, Bengaluru',
    preferredDateTime: '2025-05-12T10:00',
    notes: 'Requires North Indian Pooja Samagri kit and electric crematorium slot.',
    status: 'Coordinator Assigned',
    createdAt: 'Today, 06:20 AM',
  },
  {
    id: '#AY-2043',
    customerName: 'Suresh Gowda',
    phone: '+91 97412 88530',
    requiredService: 'Freezer Box',
    tradition: 'South Indian',
    location: 'Malleswaram, Bengaluru',
    notes: 'Family arriving from Mysuru by evening; glass-top freezer box delivered.',
    status: 'In Progress',
    createdAt: 'Yesterday, 09:15 PM',
  },
];

const DEFAULT_STAFF_ACCOUNTS: StaffAccount[] = [
  {
    id: 'staff-owner',
    name: 'ANTIMA YATRE Owner',
    email: 'owner@antimayatre.in',
    role: 'owner',
    passwordHash: null,
    salt: null,
    createdAt: 'Default Owner Account',
  },
  {
    id: 'staff-dhananjaya',
    name: 'Dhananjaya M R',
    email: 'dhananjaya.m.r479@gmail.com',
    role: 'staff',
    passwordHash: null,
    salt: null,
    createdAt: 'Pre-registered Coordinator',
  },
];

const ROUTE_PATH_MAP: Record<PageRoute, string> = {
  home: '/',
  about: '/about',
  services: '/services',
  rituals: '/rituals',
  gallery: '/gallery',
  contact: '/contact',
  staff: '/admin',
};

function mapSegmentToRoute(segment: string): PageRoute {
  switch (segment.toLowerCase()) {
    case 'about':
      return 'about';
    case 'services':
      return 'services';
    case 'rituals':
      return 'rituals';
    case 'gallery':
      return 'gallery';
    case 'contact':
      return 'contact';
    case 'admin':
    case 'staff':
    case 'owner':
      return 'staff';
    default:
      return 'home';
  }
}

function parseRouteFromLocation(): PageRoute {
  const pathSeg = window.location.pathname.replace(/^\/+|\/+$/g, '').split('/')[0] || '';
  if (pathSeg) {
    return mapSegmentToRoute(pathSeg);
  }
  const hashSeg = window.location.hash.replace(/^#\/?/, '').split('#')[0].split('/')[0] || '';
  if (hashSeg) {
    return mapSegmentToRoute(hashSeg);
  }
  return 'home';
}

function loadFromLocalStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function readLatestStaffAccounts(): StaffAccount[] {
  const raw = loadFromLocalStorage<unknown>(STORAGE_KEYS.staffAccounts, null);
  return sanitizeAndMergeStaffAccounts(raw, DEFAULT_STAFF_ACCOUNTS);
}

function writeStaffAccountsSync(accounts: StaffAccount[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.staffAccounts, JSON.stringify(accounts));
  } catch {
    // ignore storage quota errors
  }
}

function loadRawSessionFromStorage(): StaffSession | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEYS.staffSession);
    if (!raw) return null;
    return JSON.parse(raw) as StaffSession;
  } catch {
    return null;
  }
}

function writeSessionSync(session: StaffSession | null): void {
  try {
    if (session) {
      sessionStorage.setItem(STORAGE_KEYS.staffSession, JSON.stringify(session));
    } else {
      sessionStorage.removeItem(STORAGE_KEYS.staffSession);
    }
  } catch {
    // ignore
  }
}

export function formatTelHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

export function formatWhatsAppHref(phone: string, text?: string): string {
  const digits = phone.replace(/[^\d]/g, '') || '916360558941';
  if (!text) {
    return `https://wa.me/${digits}`;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function buildEnquiryWhatsAppMessage(enquiry: EnquiryItem): string {
  const lines = [
    'Namaste ANTIMA YATRE Team,',
    `New Funeral & Last-Rites Enquiry (${enquiry.id})`,
    '',
    `Name: ${enquiry.customerName}`,
    `Phone: ${enquiry.phone}`,
    `Service: ${enquiry.requiredService}`,
    `Tradition: ${enquiry.tradition}`,
    `Bengaluru Area: ${enquiry.location}`,
  ];
  if (enquiry.preferredDateTime) {
    lines.push(`Preferred Date & Time: ${enquiry.preferredDateTime.replace('T', ' ')}`);
  }
  if (enquiry.notes) {
    lines.push(`Additional Notes: ${enquiry.notes}`);
  }
  lines.push('', 'Please coordinate with us at the earliest.');
  return lines.join('\n');
}

export function openExternalLink(url: string): void {
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } catch {
    // Fallback CTA link remains visible inside the confirmation UI
  }
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) {
    return true;
  }
  return isSafeHttpUrl(trimmed);
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() =>
    loadFromLocalStorage<Language>(STORAGE_KEYS.lang, 'en')
  );
  const [route, setRoute] = useState<PageRoute>(() => parseRouteFromLocation());
  const [preselectedService, setPreselectedService] = useState<string | null>(null);

  const [services, setServices] = useState<ServiceItem[]>(() => {
    const stored = loadFromLocalStorage<ServiceItem[]>(STORAGE_KEYS.services, INITIAL_SERVICES);
    const storedById = new Map(stored.map((item) => [item.id, item]));
    return INITIAL_SERVICES.map((initial) => {
      const saved = storedById.get(initial.id);
      return saved ? { ...saved, image: initial.image } : initial;
    });
  });

  const [gallery, setGallery] = useState<GalleryItem[]>(() => {
    const stored = loadFromLocalStorage<GalleryItem[]>(STORAGE_KEYS.gallery, INITIAL_GALLERY).filter(
      (item) => item.id !== 'gal-2'
    );
    const initialById = new Map(INITIAL_GALLERY.map((item) => [item.id, item]));
    return stored.map((item) => {
      const initial = initialById.get(item.id);
      return initial ? { ...item, image: initial.image } : item;
    });
  });

  const [enquiries, setEnquiries] = useState<EnquiryItem[]>(() => {
    const stored = loadFromLocalStorage<EnquiryItem[] | null>(STORAGE_KEYS.enquiries, null);
    return Array.isArray(stored) ? stored : DEFAULT_ENQUIRIES;
  });

  const [contact, setContact] = useState<ContactSettings>(() =>
    loadFromLocalStorage<ContactSettings>(STORAGE_KEYS.contact, INITIAL_CONTACT)
  );

  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>(() =>
    readLatestStaffAccounts()
  );

  const [currentStaff, setCurrentStaff] = useState<StaffSession | null>(() => {
    const accounts = readLatestStaffAccounts();
    const rawSession = loadRawSessionFromStorage();
    return validateSessionAgainstAccounts(rawSession, accounts);
  });

  // Sync session validity whenever staffAccounts change (including password rotation or expiry)
  useEffect(() => {
    if (!currentStaff) return;
    const validated = validateSessionAgainstAccounts(currentStaff, staffAccounts);
    if (!validated) {
      setCurrentStaff(null);
      writeSessionSync(null);
    } else if (
      validated.name !== currentStaff.name ||
      validated.email !== currentStaff.email ||
      validated.role !== currentStaff.role
    ) {
      setCurrentStaff(validated);
      writeSessionSync(validated);
    }
  }, [staffAccounts, currentStaff]);

  // Cross-tab localStorage synchronization so staff updates & new enquiries appear immediately
  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === STORAGE_KEYS.staffAccounts) {
        setStaffAccounts(readLatestStaffAccounts());
      } else if (event.key === STORAGE_KEYS.enquiries) {
        const stored = loadFromLocalStorage<EnquiryItem[] | null>(STORAGE_KEYS.enquiries, null);
        if (Array.isArray(stored)) {
          setEnquiries(stored);
        }
      } else if (event.key === STORAGE_KEYS.contact) {
        setContact(loadFromLocalStorage<ContactSettings>(STORAGE_KEYS.contact, INITIAL_CONTACT));
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.lang, JSON.stringify(lang));
    } catch {
      // ignore storage quota errors
    }
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.services, JSON.stringify(services));
    } catch {
      // ignore
    }
  }, [services]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.gallery, JSON.stringify(gallery));
    } catch {
      // ignore
    }
  }, [gallery]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.enquiries, JSON.stringify(enquiries));
    } catch {
      // ignore
    }
  }, [enquiries]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.contact, JSON.stringify(contact));
    } catch {
      // ignore
    }
  }, [contact]);

  useEffect(() => {
    writeStaffAccountsSync(staffAccounts);
  }, [staffAccounts]);

  useEffect(() => {
    const syncRoute = () => {
      setRoute(parseRouteFromLocation());
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const commitAccountsUpdate = useCallback((nextAccounts: StaffAccount[]) => {
    writeStaffAccountsSync(nextAccounts);
    setStaffAccounts(nextAccounts);
  }, []);

  const persistSession = useCallback((session: StaffSession) => {
    writeSessionSync(session);
    setCurrentStaff(session);
  }, []);

  const checkStaffEmailStatus = useCallback(
    (email: string, expectedRole?: StaffRole): StaffEmailStatus => {
      return getAccountEmailStatus(staffAccounts, email, expectedRole);
    },
    [staffAccounts]
  );

  const hasOwnerRecoveryKey = useCallback(
    (email: string): boolean => {
      const normalized = normalizeEmail(email);
      const account = staffAccounts.find(
        (acc) => normalizeEmail(acc.email) === normalized && acc.role === 'owner'
      );
      return Boolean(account?.recoveryKeyHash && account?.recoveryKeySalt);
    },
    [staffAccounts]
  );

  const setupStaffPassword = useCallback(
    async (
      email: string,
      password: string,
      portalRole: StaffRole
    ): Promise<{ ok: boolean; error?: string; recoveryKey?: string }> => {
      const latestAccounts = readLatestStaffAccounts();
      const result = await activateInitialAccountPassword({
        accounts: latestAccounts,
        email,
        password,
        portalRole,
      });

      if (!result.ok || !result.updatedAccount || !result.session) {
        return { ok: false, error: result.error || 'Could not activate account.' };
      }

      const nextAccounts = latestAccounts.map((item) =>
        item.id === result.updatedAccount!.id ? result.updatedAccount! : item
      );
      commitAccountsUpdate(nextAccounts);
      persistSession(result.session);
      return { ok: true, recoveryKey: result.recoveryKey };
    },
    [commitAccountsUpdate, persistSession]
  );

  const loginStaff = useCallback(
    async (
      email: string,
      password: string,
      portalRole: StaffRole
    ): Promise<{ ok: boolean; error?: string }> => {
      const latestAccounts = readLatestStaffAccounts();
      // Keep React state reconciled with latest browser storage
      setStaffAccounts(latestAccounts);

      const result = await authenticatePortalLogin({
        accounts: latestAccounts,
        email,
        password,
        portalRole,
      });

      if (!result.ok || !result.session) {
        return { ok: false, error: result.error || 'Authentication failed.' };
      }

      persistSession(result.session);
      return { ok: true };
    },
    [persistSession]
  );

  const recoverOwnerPassword = useCallback(
    async (input: {
      email: string;
      recoveryKey?: string;
      helplineVerification?: string;
      newPassword: string;
    }): Promise<{ ok: boolean; error?: string; newRecoveryKey?: string }> => {
      const latestAccounts = readLatestStaffAccounts();
      const result = await resetOwnerPasswordWithRecovery({
        accounts: latestAccounts,
        email: input.email,
        recoveryKey: input.recoveryKey,
        helplineVerification: input.helplineVerification,
        configuredHelpline: contact.helplineNumber,
        newPassword: input.newPassword,
      });

      if (!result.ok || !result.updatedAccount) {
        return { ok: false, error: result.error || 'Could not reset owner password.' };
      }

      const nextAccounts = latestAccounts.map((item) =>
        item.id === result.updatedAccount!.id ? result.updatedAccount! : item
      );
      commitAccountsUpdate(nextAccounts);
      return { ok: true, newRecoveryKey: result.newRecoveryKey };
    },
    [commitAccountsUpdate, contact.helplineNumber]
  );

  const recoverStaffPassword = useCallback(
    async (input: {
      email: string;
      resetCode: string;
      newPassword: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      const latestAccounts = readLatestStaffAccounts();
      const result = await resetStaffPasswordWithResetCode({
        accounts: latestAccounts,
        email: input.email,
        resetCode: input.resetCode,
        newPassword: input.newPassword,
      });

      if (!result.ok || !result.updatedAccount) {
        return { ok: false, error: result.error || 'Could not reset staff password.' };
      }

      const nextAccounts = latestAccounts.map((item) =>
        item.id === result.updatedAccount!.id ? result.updatedAccount! : item
      );
      commitAccountsUpdate(nextAccounts);
      return { ok: true };
    },
    [commitAccountsUpdate]
  );

  const logoutStaff = useCallback(() => {
    writeSessionSync(null);
    setCurrentStaff(null);
  }, []);

  const addStaffAccount = useCallback(
    async (input: {
      name: string;
      email: string;
      role: StaffRole;
      password?: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (currentStaff?.role !== 'owner') {
        return { ok: false, error: 'Only the Owner account can manage staff members.' };
      }
      const latestAccounts = readLatestStaffAccounts();
      const cleanName = input.name.trim();
      const cleanEmail = normalizeEmail(input.email);
      if (!cleanName) {
        return { ok: false, error: 'Please enter the staff member name.' };
      }
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
      if (latestAccounts.some((acc) => normalizeEmail(acc.email) === cleanEmail)) {
        return { ok: false, error: 'An account with this email is already registered.' };
      }

      let salt: string | null = null;
      let passwordHash: string | null = null;
      const rawPassword = input.password || '';
      if (rawPassword.length > 0) {
        if (rawPassword.length < MIN_PASSWORD_LENGTH) {
          return {
            ok: false,
            error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
          };
        }
        salt = generateSalt();
        passwordHash = await hashSecret(rawPassword, salt);
      }

      const nowLabel = new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

      const newAccount: StaffAccount = {
        id: `staff-${Date.now()}`,
        name: cleanName,
        email: cleanEmail,
        role: input.role,
        passwordHash,
        salt,
        createdAt: `Added ${nowLabel}`,
      };

      commitAccountsUpdate([...latestAccounts, newAccount]);
      return { ok: true };
    },
    [currentStaff, commitAccountsUpdate]
  );

  const resetStaffPassword = useCallback(
    async (accountId: string, newPassword: string): Promise<{ ok: boolean; error?: string }> => {
      if (currentStaff?.role !== 'owner') {
        return { ok: false, error: 'Only the Owner account can reset staff passwords.' };
      }
      if (newPassword.length < MIN_PASSWORD_LENGTH) {
        return {
          ok: false,
          error: `New password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
        };
      }
      const latestAccounts = readLatestStaffAccounts();
      const target = latestAccounts.find((acc) => acc.id === accountId);
      if (!target) {
        return { ok: false, error: 'Staff account not found.' };
      }
      const salt = generateSalt();
      const passwordHash = await hashSecret(newPassword, salt);
      const updatedAccount: StaffAccount = {
        ...target,
        salt,
        passwordHash,
        resetCodeHash: null,
        resetCodeSalt: null,
        resetCodeExpiresAt: null,
        updatedAt: new Date().toISOString(),
      };
      const nextAccounts = latestAccounts.map((acc) =>
        acc.id === accountId ? updatedAccount : acc
      );
      commitAccountsUpdate(nextAccounts);

      // If Owner updated their own password, refresh their session passwordVersion so they stay signed in
      if (currentStaff.id === accountId) {
        persistSession({
          ...currentStaff,
          passwordVersion: salt,
        });
      }
      return { ok: true };
    },
    [currentStaff, commitAccountsUpdate, persistSession]
  );

  const issueStaffResetCode = useCallback(
    async (
      accountId: string
    ): Promise<{ ok: boolean; error?: string; resetCode?: string; expiresAt?: number }> => {
      if (currentStaff?.role !== 'owner') {
        return { ok: false, error: 'Only the Owner account can generate reset codes.' };
      }
      const latestAccounts = readLatestStaffAccounts();
      const target = latestAccounts.find((acc) => acc.id === accountId);
      if (!target) {
        return { ok: false, error: 'Staff account not found.' };
      }
      if (target.role !== 'staff') {
        return {
          ok: false,
          error: 'One-time reset codes are issued for Staff Coordinator accounts. Use Owner Recovery Key for Owner accounts.',
        };
      }

      const resetCode = generateOneTimeResetCode();
      const resetCodeSalt = generateSalt();
      const resetCodeHash = await hashSecret(normalizeCode(resetCode), resetCodeSalt);
      const expiresAt = Date.now() + STAFF_RESET_CODE_TTL_MS;

      const nextAccounts = latestAccounts.map((acc) =>
        acc.id === accountId
          ? {
              ...acc,
              resetCodeHash,
              resetCodeSalt,
              resetCodeExpiresAt: expiresAt,
            }
          : acc
      );
      commitAccountsUpdate(nextAccounts);
      return { ok: true, resetCode, expiresAt };
    },
    [currentStaff, commitAccountsUpdate]
  );

  const regenerateOwnerRecoveryKey = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
    recoveryKey?: string;
  }> => {
    if (currentStaff?.role !== 'owner') {
      return { ok: false, error: 'Only the Owner account can rotate the Owner Recovery Key.' };
    }
    const latestAccounts = readLatestStaffAccounts();
    const target = latestAccounts.find((acc) => acc.id === currentStaff.id);
    if (!target) {
      return { ok: false, error: 'Owner account not found.' };
    }

    const recoveryKey = generateRecoveryKey();
    const recoveryKeySalt = generateSalt();
    const recoveryKeyHash = await hashSecret(normalizeCode(recoveryKey), recoveryKeySalt);

    const nextAccounts = latestAccounts.map((acc) =>
      acc.id === target.id
        ? {
            ...acc,
            recoveryKeySalt,
            recoveryKeyHash,
            updatedAt: new Date().toISOString(),
          }
        : acc
    );
    commitAccountsUpdate(nextAccounts);
    return { ok: true, recoveryKey };
  }, [currentStaff, commitAccountsUpdate]);

  const removeStaffAccount = useCallback(
    (accountId: string): { ok: boolean; error?: string } => {
      if (currentStaff?.role !== 'owner') {
        return { ok: false, error: 'Only the Owner account can remove staff members.' };
      }
      if (currentStaff.id === accountId) {
        return { ok: false, error: 'You cannot remove the currently signed-in account.' };
      }
      const latestAccounts = readLatestStaffAccounts();
      const target = latestAccounts.find((acc) => acc.id === accountId);
      if (!target) {
        return { ok: false, error: 'Staff account not found.' };
      }
      const ownerCount = latestAccounts.filter((acc) => acc.role === 'owner').length;
      if (target.role === 'owner' && ownerCount <= 1) {
        return { ok: false, error: 'At least one Owner account must remain active.' };
      }
      commitAccountsUpdate(latestAccounts.filter((acc) => acc.id !== accountId));
      return { ok: true };
    },
    [currentStaff, commitAccountsUpdate]
  );

  const setLang = (nextLang: Language) => {
    setLangState(nextLang);
  };

  const navigate = (
    nextRoute: PageRoute,
    options?: { anchor?: string; serviceName?: string }
  ) => {
    if (options?.serviceName) {
      setPreselectedService(options.serviceName);
    }
    setRoute(nextRoute);
    const targetPath = ROUTE_PATH_MAP[nextRoute] || '/';
    if (window.location.pathname !== targetPath || window.location.hash) {
      window.history.pushState({}, '', targetPath);
    }
    if (options?.anchor) {
      setTimeout(() => {
        const el = document.getElementById(options.anchor!);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const updateServiceDescription = (
    serviceId: string,
    enDescription: string,
    knDescription?: string
  ) => {
    setServices((prev) =>
      prev.map((s) =>
        s.id === serviceId
          ? {
              ...s,
              description: {
                en: enDescription,
                kn: knDescription !== undefined ? knDescription : s.description.kn,
              },
            }
          : s
      )
    );
  };

  const addGalleryItem = (item: Omit<GalleryItem, 'id'>) => {
    const newItem: GalleryItem = {
      ...item,
      id: `gal-${Date.now()}`,
    };
    setGallery((prev) => [newItem, ...prev]);
  };

  const removeGalleryItem = (id: string) => {
    setGallery((prev) => prev.filter((item) => item.id !== id));
  };

  const addEnquiry = (input: EnquiryInput): { enquiry: EnquiryItem; whatsappUrl: string } => {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const timestamp = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

    const newEnquiry: EnquiryItem = {
      id: `#AY-${randomSuffix}`,
      customerName: input.customerName.trim(),
      phone: input.phone.trim(),
      requiredService: input.requiredService,
      tradition: input.tradition,
      location: input.location.trim() || 'Bengaluru',
      preferredDateTime: input.preferredDateTime?.trim() || undefined,
      notes: input.notes?.trim() || undefined,
      status: 'Pending Call',
      createdAt: timestamp,
    };

    setEnquiries((prev) => {
      const updated = [newEnquiry, ...prev];
      try {
        localStorage.setItem(STORAGE_KEYS.enquiries, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });

    const message = buildEnquiryWhatsAppMessage(newEnquiry);
    const whatsappUrl = formatWhatsAppHref(contact.whatsappNumber, message);
    return { enquiry: newEnquiry, whatsappUrl };
  };

  const updateEnquiryStatus = (id: string, status: EnquiryStatus) => {
    setEnquiries((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status } : item))
    );
  };

  const updateContact = (next: ContactSettings) => {
    setContact(next);
  };

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        route,
        navigate,
        preselectedService,
        setPreselectedService,
        services,
        updateServiceDescription,
        gallery,
        addGalleryItem,
        removeGalleryItem,
        enquiries,
        addEnquiry,
        updateEnquiryStatus,
        contact,
        updateContact,
        staffAccounts,
        currentStaff,
        checkStaffEmailStatus,
        hasOwnerRecoveryKey,
        setupStaffPassword,
        loginStaff,
        recoverOwnerPassword,
        recoverStaffPassword,
        logoutStaff,
        addStaffAccount,
        resetStaffPassword,
        issueStaffResetCode,
        regenerateOwnerRecoveryKey,
        removeStaffAccount,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
