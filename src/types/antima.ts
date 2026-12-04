export type Language = 'en' | 'kn';

export type PageRoute =
  | 'home'
  | 'about'
  | 'services'
  | 'rituals'
  | 'gallery'
  | 'contact'
  | 'staff'
  | 'owner-register'
  | 'owner-login'
  | 'owner-dashboard';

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

export type StaffRole = 'owner' | 'staff';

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
  completedAt?: string;
}

export interface WhatsAppDeliveryStatus {
  status: 'sent' | 'delivered' | 'read' | 'failed' | 'skipped';
  recipient: string;
  templateName: string;
  messageId?: string;
  error?: string;
  attemptedAt: string;
  updatedAt?: string;
  retryCount?: number;
}

export interface OwnerNotificationItem {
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
  ownerWhatsApp: WhatsAppDeliveryStatus;
  customerWhatsApp: WhatsAppDeliveryStatus;
}

export interface EnquirySubmissionResult {
  id: string;
  requiredService: string;
  businessContactNumber: string;
  notifications?: {
    ownerWhatsApp: WhatsAppDeliveryStatus;
    customerWhatsApp: WhatsAppDeliveryStatus;
  };
}

export interface DeletedEnquiryItem extends EnquiryItem {
  completedAt: string;
  deletedAt: string;
  deletedBy: string;
}

export interface ContactSettings {
  helplineNumber: string;
  whatsappNumber: string;
  mapsUrl: string;
}
