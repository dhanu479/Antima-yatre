export type Language = 'en' | 'kn';

export type PageRoute =
  | 'home'
  | 'about'
  | 'services'
  | 'rituals'
  | 'gallery'
  | 'contact'
  | 'staff';

export type ServiceCategoryId =
  | 'transportation'
  | 'pooja-items'
  | 'religious-services'
  | 'funeral-facilities'
  | 'cremation-services';

export interface LocalizedText {
  en: string;
  kn: string;
}

export interface ServiceItem {
  id: string;
  categoryId: ServiceCategoryId;
  name: LocalizedText;
  description: LocalizedText;
  image: string;
  imageAlt: string;
}

export interface ServiceCategory {
  id: ServiceCategoryId;
  code: string;
  title: LocalizedText;
  overviewCta: LocalizedText;
  iconName: string;
  isDarkCard?: boolean;
  spanTwoCols?: boolean;
  summaryText?: LocalizedText;
}

export type GalleryCategoryId =
  | 'all'
  | 'transportation'
  | 'pooja'
  | 'pallakki'
  | 'cremation';

export interface GalleryItem {
  id: string;
  category: Exclude<GalleryCategoryId, 'all'>;
  categoryLabel: LocalizedText;
  title: LocalizedText;
  description: LocalizedText;
  image: string;
  imageAlt: string;
}

export type EnquiryStatus =
  | 'Pending Call'
  | 'Coordinator Assigned'
  | 'In Progress'
  | 'Completed';

export interface EnquiryItem {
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
}

export interface ContactSettings {
  helplineNumber: string;
  whatsappNumber: string;
  mapsUrl: string;
}

export type StaffRole = 'owner' | 'staff';

export interface StaffAccount {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  passwordHash: string | null;
  salt: string | null;
  createdAt: string;
  recoveryKeyHash?: string | null;
  recoveryKeySalt?: string | null;
  resetCodeHash?: string | null;
  resetCodeSalt?: string | null;
  resetCodeExpiresAt?: number | null;
  updatedAt?: string;
}

export interface StaffSession {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  sessionToken: string;
  passwordVersion: string;
  issuedAt: number;
  expiresAt: number;
}


