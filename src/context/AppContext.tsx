import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  INITIAL_CONTACT,
  INITIAL_GALLERY,
  INITIAL_SERVICES,
} from '../data/initialData';
import {
  ContactSettings,
  DeletedEnquiryItem,
  EnquiryItem,
  EnquiryStatus,
  EnquirySubmissionResult,
  GalleryItem,
  Language,
  OwnerNotificationItem,
  PageRoute,
  ServiceItem,
  StaffRole,
} from '../types/antima';

export interface StaffAuthState {
  loading: boolean;
  configured: boolean;
  ownerRegistered: boolean;
  authenticated: boolean;
  email: string | null;
  username: string | null;
  role: StaffRole | null;
  adminEmailHint: string;
}

interface AppContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  route: PageRoute;
  navigate: (route: PageRoute, options?: { anchor?: string; serviceName?: string }) => void;
  preselectedService: string | null;
  setPreselectedService: (service: string | null) => void;
  services: ServiceItem[];
  updateServiceDescription: (serviceId: string, enDescription: string) => void;
  gallery: GalleryItem[];
  addGalleryItem: (item: Omit<GalleryItem, 'id'>) => void;
  enquiries: EnquiryItem[];
  enquiriesLoading: boolean;
  loadAdminEnquiries: () => Promise<void>;
  deletedEnquiries: DeletedEnquiryItem[];
  deletedEnquiriesLoading: boolean;
  loadDeletedEnquiries: () => Promise<void>;
  deleteCompletedEnquiry: (id: string) => Promise<{ ok: boolean; error?: string }>;
  restoreDeletedEnquiry: (id: string) => Promise<{ ok: boolean; error?: string }>;
  permanentlyDeleteEnquiry: (id: string) => Promise<{ ok: boolean; error?: string }>;
  ownerNotifications: OwnerNotificationItem[];
  unreadNotificationsCount: number;
  loadOwnerNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  retryFailedNotification: (id: string) => Promise<{ ok: boolean; error?: string }>;
  addEnquiry: (input: {
    customerName: string;
    phone: string;
    requiredService: string;
    tradition: string;
    location: string;
    preferredDateTime?: string;
    notes?: string;
    whatsappConsent?: boolean;
    source?: 'quick_support' | 'service_booking';
  }) => Promise<EnquirySubmissionResult>;
  updateEnquiryStatus: (id: string, status: EnquiryStatus) => Promise<boolean>;
  contact: ContactSettings;
  updateContact: (next: ContactSettings) => void;
  staffAuth: StaffAuthState;
  checkStaffStatus: () => Promise<void>;
  setupStaffPassword: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  loginStaff: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  registerOwner: (input: {
    token: string;
    username: string;
    email: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  loginOwner: (
    identifier: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  requestOwnerPasswordReset: (
    email: string
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  resetOwnerPassword: (
    token: string,
    newPassword: string
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  logoutStaff: () => Promise<void>;
}

const STORAGE_KEYS = {
  lang: 'antima_yatre_lang_v1',
  services: 'antima_yatre_services_v1',
  gallery: 'antima_yatre_gallery_v1',
  legacyEnquiries: 'antima_yatre_enquiries_v1',
  contact: 'antima_yatre_contact_v1',
};

const ROUTE_PATH_MAP: Record<PageRoute, string> = {
  home: '/',
  about: '/about',
  services: '/services',
  rituals: '/rituals',
  gallery: '/gallery',
  contact: '/contact',
  staff: '/admin',
  'owner-register': '/owner/register',
  'owner-login': '/owner/login',
  'owner-dashboard': '/owner/dashboard',
};

function mapPathToRoute(pathname: string): PageRoute {
  const parts = pathname.replace(/^\/+|\/+$/g, '').toLowerCase().split('/').filter(Boolean);
  if (parts.length === 0) return 'home';
  if (parts[0] === 'owner') {
    if (parts[1] === 'register') return 'owner-register';
    if (parts[1] === 'login') return 'owner-login';
    return 'owner-dashboard';
  }
  switch (parts[0]) {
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
      return 'staff';
    default:
      return 'home';
  }
}

function parseRouteFromLocation(): PageRoute {
  const pathname = window.location.pathname;
  if (pathname && pathname !== '/') {
    return mapPathToRoute(pathname);
  }
  const hashPath = window.location.hash.replace(/^#\/?/, '').split('#')[0] || '';
  if (hashPath) {
    return mapPathToRoute(hashPath);
  }
  return 'home';
}

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() =>
    loadFromStorage<Language>(STORAGE_KEYS.lang, 'en')
  );
  const [route, setRoute] = useState<PageRoute>(() => parseRouteFromLocation());
  const [preselectedService, setPreselectedService] = useState<string | null>(null);
  const [services, setServices] = useState<ServiceItem[]>(() => {
    const stored = loadFromStorage<ServiceItem[]>(STORAGE_KEYS.services, INITIAL_SERVICES);
    const storedById = new Map(stored.map((item) => [item.id, item]));
    return INITIAL_SERVICES.map((initial) => {
      const saved = storedById.get(initial.id);
      return saved ? { ...saved, image: initial.image } : initial;
    });
  });
  const [gallery, setGallery] = useState<GalleryItem[]>(() => {
    const stored = loadFromStorage<GalleryItem[]>(STORAGE_KEYS.gallery, INITIAL_GALLERY).filter(
      (item) => item.id !== 'gal-2'
    );
    const initialById = new Map(INITIAL_GALLERY.map((item) => [item.id, item]));
    return stored.map((item) => {
      const initial = initialById.get(item.id);
      return initial ? { ...item, image: initial.image } : item;
    });
  });
  const [enquiries, setEnquiries] = useState<EnquiryItem[]>([]);
  const [enquiriesLoading, setEnquiriesLoading] = useState(false);
  const [deletedEnquiries, setDeletedEnquiries] = useState<DeletedEnquiryItem[]>([]);
  const [deletedEnquiriesLoading, setDeletedEnquiriesLoading] = useState(false);
  const [ownerNotifications, setOwnerNotifications] = useState<OwnerNotificationItem[]>([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [contact, setContact] = useState<ContactSettings>(() =>
    loadFromStorage<ContactSettings>(STORAGE_KEYS.contact, INITIAL_CONTACT)
  );

  // Staff auth token is held strictly in JS memory (never localStorage/sessionStorage).
  // Server-issued HttpOnly cookie maintains login across page reloads.
  const staffTokenRef = useRef<string | null>(null);
  const [staffAuth, setStaffAuth] = useState<StaffAuthState>({
    loading: true,
    configured: true,
    ownerRegistered: false,
    authenticated: false,
    email: null,
    username: null,
    role: null,
    adminEmailHint: 'dhananjaya.m.r479@gmail.com',
  });

  // Remove any legacy unauthenticated customer enquiries cached in localStorage
  useEffect(() => {
    try {
      localStorage.removeItem(STORAGE_KEYS.legacyEnquiries);
    } catch {
      // ignore
    }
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
      localStorage.setItem(STORAGE_KEYS.contact, JSON.stringify(contact));
    } catch {
      // ignore
    }
  }, [contact]);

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

  const buildAuthHeaders = useCallback((includeJson = false): Record<string, string> => {
    const headers: Record<string, string> = {
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (includeJson) {
      headers['Content-Type'] = 'application/json';
    }
    if (staffTokenRef.current) {
      headers.Authorization = `Bearer ${staffTokenRef.current}`;
    }
    return headers;
  }, []);

  const checkStaffStatus = useCallback(async () => {
    setStaffAuth((prev) => ({ ...prev, loading: true }));
    try {
      const res = await fetch('/api/admin/status', {
        method: 'GET',
        credentials: 'include',
        headers: buildAuthHeaders(false),
      });
      if (!res.ok) {
        setStaffAuth({
          loading: false,
          configured: true,
          ownerRegistered: false,
          authenticated: false,
          email: null,
          username: null,
          role: null,
          adminEmailHint: 'dhananjaya.m.r479@gmail.com',
        });
        return;
      }
      const data = await res.json();
      setStaffAuth({
        loading: false,
        configured: Boolean(data.configured),
        ownerRegistered: Boolean(data.ownerRegistered),
        authenticated: Boolean(data.authenticated),
        email: typeof data.email === 'string' ? data.email : null,
        username: typeof data.username === 'string' ? data.username : null,
        role: data.role === 'owner' || data.role === 'staff' ? data.role : null,
        adminEmailHint:
          typeof data.adminEmailHint === 'string'
            ? data.adminEmailHint
            : 'dhananjaya.m.r479@gmail.com',
      });
    } catch {
      setStaffAuth((prev) => ({
        ...prev,
        loading: false,
        authenticated: false,
        email: null,
        username: null,
        role: null,
      }));
    }
  }, [buildAuthHeaders]);

  const loadAdminEnquiries = useCallback(async () => {
    setEnquiriesLoading(true);
    try {
      const res = await fetch('/api/admin/enquiries', {
        method: 'GET',
        credentials: 'include',
        headers: buildAuthHeaders(false),
      });
      if (res.status === 401) {
        staffTokenRef.current = null;
        setEnquiries([]);
        setDeletedEnquiries([]);
        setStaffAuth((prev) => ({ ...prev, authenticated: false, email: null, role: null }));
        return;
      }
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.enquiries)) {
          setEnquiries(data.enquiries);
        }
      }
    } finally {
      setEnquiriesLoading(false);
    }
  }, [buildAuthHeaders]);

  const loadDeletedEnquiries = useCallback(async () => {
    setDeletedEnquiriesLoading(true);
    try {
      const res = await fetch('/api/admin/deleted-enquiries', {
        method: 'GET',
        credentials: 'include',
        headers: buildAuthHeaders(false),
      });
      if (res.status === 401) {
        staffTokenRef.current = null;
        setEnquiries([]);
        setDeletedEnquiries([]);
        setStaffAuth((prev) => ({ ...prev, authenticated: false, email: null, role: null }));
        return;
      }
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.deletedEnquiries)) {
          setDeletedEnquiries(data.deletedEnquiries);
        }
      }
    } finally {
      setDeletedEnquiriesLoading(false);
    }
  }, [buildAuthHeaders]);

  const deleteCompletedEnquiry = useCallback(
    async (id: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch(`/api/admin/enquiries/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          credentials: 'include',
          headers: buildAuthHeaders(false),
        });
        if (res.status === 401) {
          staffTokenRef.current = null;
          setEnquiries([]);
          setDeletedEnquiries([]);
          setStaffAuth((prev) => ({ ...prev, authenticated: false, email: null, role: null }));
          return { ok: false, error: 'Authentication required.' };
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data.error || 'Could not delete enquiry.' };
        }
        setEnquiries((prev) => prev.filter((item) => item.id !== id));
        if (data.deleted) {
          setDeletedEnquiries((prev) => [data.deleted, ...prev.filter((d) => d.id !== id)]);
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error. Please try again.' };
      }
    },
    [buildAuthHeaders]
  );

  const restoreDeletedEnquiry = useCallback(
    async (id: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch(`/api/admin/deleted-enquiries/${encodeURIComponent(id)}/restore`, {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(false),
        });
        if (res.status === 401) {
          staffTokenRef.current = null;
          setEnquiries([]);
          setDeletedEnquiries([]);
          setStaffAuth((prev) => ({ ...prev, authenticated: false, email: null, role: null }));
          return { ok: false, error: 'Authentication required.' };
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data.error || 'Could not restore enquiry.' };
        }
        setDeletedEnquiries((prev) => prev.filter((item) => item.id !== id));
        if (data.enquiry) {
          setEnquiries((prev) => [data.enquiry, ...prev.filter((e) => e.id !== id)]);
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error. Please try again.' };
      }
    },
    [buildAuthHeaders]
  );

  const permanentlyDeleteEnquiry = useCallback(
    async (id: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch(
          `/api/admin/deleted-enquiries/${encodeURIComponent(id)}/permanent`,
          {
            method: 'DELETE',
            credentials: 'include',
            headers: buildAuthHeaders(false),
          }
        );
        if (res.status === 401) {
          staffTokenRef.current = null;
          setEnquiries([]);
          setDeletedEnquiries([]);
          setStaffAuth((prev) => ({ ...prev, authenticated: false, email: null, role: null }));
          return { ok: false, error: 'Authentication required.' };
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data.error || 'Could not permanently delete enquiry.' };
        }
        setDeletedEnquiries((prev) => prev.filter((item) => item.id !== id));
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error. Please try again.' };
      }
    },
    [buildAuthHeaders]
  );

  const setupStaffPassword = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/admin/setup', {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(true),
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data.error || 'Could not configure staff password.' };
        }
        if (typeof data.token === 'string') {
          staffTokenRef.current = data.token;
        }
        setStaffAuth((prev) => ({
          ...prev,
          loading: false,
          configured: true,
          authenticated: true,
          email: data.email || email.trim().toLowerCase(),
          role: data.role === 'owner' || data.role === 'staff' ? data.role : 'owner',
        }));
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error. Please try again.' };
      }
    },
    [buildAuthHeaders]
  );

  const loginStaff = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/admin/login', {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(true),
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data.error || 'Invalid staff email or password.' };
        }
        if (typeof data.token === 'string') {
          staffTokenRef.current = data.token;
        }
        setStaffAuth((prev) => ({
          ...prev,
          loading: false,
          configured: true,
          authenticated: true,
          email: data.email || email.trim().toLowerCase(),
          role: data.role === 'owner' || data.role === 'staff' ? data.role : 'owner',
        }));
        return { ok: true };
      } catch {
        return { ok: false, error: 'Unable to sign in right now. Please try again.' };
      }
    },
    [buildAuthHeaders]
  );

  const registerOwner = useCallback(
    async (input: {
      token: string;
      username: string;
      email: string;
      password: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/owner/register', {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(true),
          body: JSON.stringify(input),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data.error || 'Could not complete owner registration.' };
        }
        if (typeof data.token === 'string') {
          staffTokenRef.current = data.token;
        }
        setStaffAuth((prev) => ({
          ...prev,
          loading: false,
          ownerRegistered: true,
          authenticated: true,
          email: data.email || input.email.trim().toLowerCase(),
          username: data.username || input.username.trim(),
          role: 'owner',
        }));
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error. Please try again.' };
      }
    },
    [buildAuthHeaders]
  );

  const loginOwner = useCallback(
    async (identifier: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/owner/login', {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(true),
          body: JSON.stringify({ identifier, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data.error || 'Invalid owner credentials.' };
        }
        if (typeof data.token === 'string') {
          staffTokenRef.current = data.token;
        }
        setStaffAuth((prev) => ({
          ...prev,
          loading: false,
          ownerRegistered: true,
          authenticated: true,
          email: data.email || null,
          username: data.username || null,
          role: 'owner',
        }));
        return { ok: true };
      } catch {
        return { ok: false, error: 'Unable to sign in right now. Please try again.' };
      }
    },
    [buildAuthHeaders]
  );

  const requestOwnerPasswordReset = useCallback(
    async (email: string): Promise<{ ok: boolean; message?: string; error?: string }> => {
      try {
        const res = await fetch('/api/owner/forgot-password', {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(true),
          body: JSON.stringify({ email }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data.error || 'Could not process reset request.' };
        }
        return { ok: true, message: data.message };
      } catch {
        return { ok: false, error: 'Network error. Please try again.' };
      }
    },
    [buildAuthHeaders]
  );

  const resetOwnerPassword = useCallback(
    async (
      token: string,
      newPassword: string
    ): Promise<{ ok: boolean; message?: string; error?: string }> => {
      try {
        const res = await fetch('/api/owner/reset-password', {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(true),
          body: JSON.stringify({ token, newPassword }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data.error || 'Could not reset password.' };
        }
        return { ok: true, message: data.message };
      } catch {
        return { ok: false, error: 'Network error. Please try again.' };
      }
    },
    [buildAuthHeaders]
  );

  const logoutStaff = useCallback(async () => {
    try {
      await fetch('/api/owner/logout', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(false),
      });
    } finally {
      staffTokenRef.current = null;
      setEnquiries([]);
      setDeletedEnquiries([]);
      setStaffAuth((prev) => ({
        ...prev,
        authenticated: false,
        email: null,
        username: null,
        role: null,
      }));
    }
  }, [buildAuthHeaders]);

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

  const updateServiceDescription = (serviceId: string, enDescription: string) => {
    setServices((prev) =>
      prev.map((s) =>
        s.id === serviceId
          ? { ...s, description: { ...s.description, en: enDescription } }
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

  const loadOwnerNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/owner/notifications', {
        method: 'GET',
        credentials: 'include',
        headers: buildAuthHeaders(false),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.notifications)) {
        setOwnerNotifications(data.notifications);
      }
      if (typeof data.unreadCount === 'number') {
        setUnreadNotificationsCount(data.unreadCount);
      }
    } catch {
      // ignore
    }
  }, [buildAuthHeaders]);

  const markNotificationRead = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/owner/notifications/${encodeURIComponent(id)}/read`, {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(false),
        });
        if (!res.ok) return;
        const data = await res.json();
        setOwnerNotifications((prev) =>
          prev.map((item) => (item.id === id ? { ...item, read: true } : item))
        );
        if (typeof data.unreadCount === 'number') {
          setUnreadNotificationsCount(data.unreadCount);
        }
      } catch {
        // ignore
      }
    },
    [buildAuthHeaders]
  );

  const markAllNotificationsRead = useCallback(async () => {
    try {
      const res = await fetch('/api/owner/notifications/read-all', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(false),
      });
      if (!res.ok) return;
      setOwnerNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
      setUnreadNotificationsCount(0);
    } catch {
      // ignore
    }
  }, [buildAuthHeaders]);

  const retryFailedNotification = useCallback(
    async (id: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch(`/api/owner/notifications/${encodeURIComponent(id)}/retry`, {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(false),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data.error || 'Could not retry WhatsApp notification.' };
        }
        if (data.notification) {
          setOwnerNotifications((prev) =>
            prev.map((item) => (item.id === id ? data.notification : item))
          );
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error while retrying notification.' };
      }
    },
    [buildAuthHeaders]
  );

  // Subscribe to real-time Owner SSE notifications when signed in as Owner
  useEffect(() => {
    if (!staffAuth.authenticated || staffAuth.role !== 'owner') {
      setOwnerNotifications([]);
      setUnreadNotificationsCount(0);
      return;
    }

    loadOwnerNotifications();

    const eventSource = new EventSource('/api/owner/notifications/stream', {
      withCredentials: true,
    });

    eventSource.addEventListener('new_enquiry', (event) => {
      try {
        const notif = JSON.parse((event as MessageEvent).data) as OwnerNotificationItem;
        setOwnerNotifications((prev) => [notif, ...prev.filter((n) => n.id !== notif.id)]);
        setUnreadNotificationsCount((prev) => prev + 1);
        loadAdminEnquiries();
      } catch {
        // ignore malformed event
      }
    });

    eventSource.addEventListener('notification_updated', (event) => {
      try {
        const notif = JSON.parse((event as MessageEvent).data) as OwnerNotificationItem;
        setOwnerNotifications((prev) =>
          prev.map((item) => (item.id === notif.id ? notif : item))
        );
      } catch {
        // ignore malformed event
      }
    });

    return () => {
      eventSource.close();
    };
  }, [staffAuth.authenticated, staffAuth.role, loadOwnerNotifications, loadAdminEnquiries]);

  const addEnquiry = async (input: {
    customerName: string;
    phone: string;
    requiredService: string;
    tradition: string;
    location: string;
    preferredDateTime?: string;
    notes?: string;
    whatsappConsent?: boolean;
    source?: 'quick_support' | 'service_booking';
  }): Promise<EnquirySubmissionResult> => {
    const res = await fetch('/api/enquiries', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({
        customerName: input.customerName.trim(),
        phone: input.phone.trim(),
        requiredService: input.requiredService,
        tradition: input.tradition,
        location: input.location.trim() || 'Bengaluru',
        preferredDateTime: input.preferredDateTime,
        notes: input.notes?.trim(),
        whatsappConsent: input.whatsappConsent !== false,
        source: input.source || 'service_booking',
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Could not submit enquiry. Please call our 24/7 helpline.');
    }

    const data = await res.json();
    return {
      id: String(data.id),
      requiredService: String(data.requiredService || input.requiredService),
      businessContactNumber: String(data.businessContactNumber || '+91 99459 96631'),
      notifications: data.notifications,
    };
  };

  const updateEnquiryStatus = async (
    id: string,
    status: EnquiryStatus
  ): Promise<boolean> => {
    try {
      const res = await fetch(`/api/admin/enquiries/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ status }),
      });
      if (res.status === 401) {
        staffTokenRef.current = null;
        setEnquiries([]);
        setStaffAuth((prev) => ({ ...prev, authenticated: false, email: null }));
        return false;
      }
      if (!res.ok) return false;
      const data = await res.json();
      if (data.enquiry) {
        setEnquiries((prev) =>
          prev.map((item) => (item.id === id ? data.enquiry : item))
        );
      }
      return true;
    } catch {
      return false;
    }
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
        enquiries,
        enquiriesLoading,
        loadAdminEnquiries,
        deletedEnquiries,
        deletedEnquiriesLoading,
        loadDeletedEnquiries,
        deleteCompletedEnquiry,
        restoreDeletedEnquiry,
        permanentlyDeleteEnquiry,
        ownerNotifications,
        unreadNotificationsCount,
        loadOwnerNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        retryFailedNotification,
        addEnquiry,
        updateEnquiryStatus,
        contact,
        updateContact,
        staffAuth,
        checkStaffStatus,
        setupStaffPassword,
        loginStaff,
        registerOwner,
        loginOwner,
        requestOwnerPasswordReset,
        resetOwnerPassword,
        logoutStaff,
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

export function formatTelHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

export function formatWhatsAppHref(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  return `https://wa.me/${digits}`;
}
