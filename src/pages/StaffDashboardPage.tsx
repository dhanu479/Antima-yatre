import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import {
  formatTelHref,
  formatWhatsAppHref,
  isSafeHttpUrl,
  isSafeImageUrl,
  useApp,
} from '../context/AppContext';
import { AntimaYatreEmblem, SafeImage } from '../components/Emblem';
import {
  EnquiryStatus,
  GalleryCategoryId,
  StaffRole,
} from '../types/antima';

type DashboardTab = 'enquiries' | 'services' | 'gallery' | 'contact' | 'staff';
type AuthViewMode = 'signin' | 'forgot';

const ENQUIRY_STATUS_OPTIONS: EnquiryStatus[] = [
  'Pending Call',
  'Coordinator Assigned',
  'In Progress',
  'Completed',
];

const GALLERY_CATEGORY_LABELS: Record<
  Exclude<GalleryCategoryId, 'all'>,
  { en: string; kn: string }
> = {
  transportation: { en: 'Transportation', kn: 'ಸಾರಿಗೆ ವ್ಯವಸ್ಥೆ' },
  pooja: { en: 'Pooja Samagri', kn: 'ಪೂಜಾ ಸಾಮಗ್ರಿ' },
  pallakki: { en: 'Pallakki Decorations', kn: 'ಪಲ್ಲಕ್ಕಿ ಅಲಂಕಾರ' },
  cremation: { en: 'Cremation Facilities', kn: 'ದಹನ ಸೌಲಭ್ಯಗಳು' },
};

function getStatusBadgeClasses(status: EnquiryStatus): string {
  switch (status) {
    case 'Pending Call':
      return 'bg-amber-100 text-amber-900 border-amber-300';
    case 'Coordinator Assigned':
      return 'bg-sky-100 text-sky-900 border-sky-300';
    case 'In Progress':
      return 'bg-indigo-100 text-indigo-900 border-indigo-300';
    case 'Completed':
      return 'bg-emerald-100 text-emerald-900 border-emerald-300';
  }
}

export const StaffDashboardPage: React.FC = () => {
  const {
    navigate,
    services,
    updateServiceDescription,
    gallery,
    addGalleryItem,
    removeGalleryItem,
    enquiries,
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
  } = useApp();

  // Separate Owner Portal vs Staff Portal auth screen state
  const [portalRole, setPortalRole] = useState<StaffRole>('owner');
  const [authViewMode, setAuthViewMode] = useState<AuthViewMode>('signin');
  const [authEmail, setAuthEmail] = useState('owner@antimayatre.in');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirmPassword, setAuthConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Forgot Password state
  const [recoveryInput, setRecoveryInput] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [newlyIssuedRecoveryKey, setNewlyIssuedRecoveryKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  // Dashboard navigation state
  const [activeTab, setActiveTab] = useState<DashboardTab>('enquiries');

  // Enquiries filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | EnquiryStatus>('ALL');

  // Services edit state
  const [serviceDrafts, setServiceDrafts] = useState<
    Record<string, { en: string; kn: string }>
  >({});
  const [savedServiceId, setSavedServiceId] = useState<string | null>(null);

  // Gallery add form state
  const [galCategory, setGalCategory] =
    useState<Exclude<GalleryCategoryId, 'all'>>('transportation');
  const [galTitleEn, setGalTitleEn] = useState('');
  const [galTitleKn, setGalTitleKn] = useState('');
  const [galDescEn, setGalDescEn] = useState('');
  const [galImage, setGalImage] = useState('');
  const [galFeedback, setGalFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  // Contact settings form state
  const [helplineDraft, setHelplineDraft] = useState(contact.helplineNumber);
  const [whatsappDraft, setWhatsappDraft] = useState(contact.whatsappNumber);
  const [mapsDraft, setMapsDraft] = useState(contact.mapsUrl);
  const [contactFeedback, setContactFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  // Owner-only Manage Staff state
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<StaffRole>('staff');
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [staffFeedback, setStaffFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);
  const [resettingAccountId, setResettingAccountId] = useState<string | null>(null);
  const [resetPasswordDraft, setResetPasswordDraft] = useState('');
  const [issuedStaffResetCode, setIssuedStaffResetCode] = useState<{
    accountId: string;
    email: string;
    code: string;
    expiresAt: number;
  } | null>(null);

  const emailStatus = checkStaffEmailStatus(authEmail, portalRole);
  const ownerHasKey = hasOwnerRecoveryKey(authEmail);

  const filteredEnquiries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enquiries.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.customerName.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.requiredService.toLowerCase().includes(q)
      );
    });
  }, [enquiries, searchQuery, statusFilter]);

  const pendingCallsCount = useMemo(
    () => enquiries.filter((item) => item.status === 'Pending Call').length,
    [enquiries]
  );

  const handleSwitchPortalRole = (nextRole: StaffRole) => {
    setPortalRole(nextRole);
    setAuthViewMode('signin');
    setAuthError(null);
    setAuthSuccess(null);
    setAuthPassword('');
    setAuthConfirmPassword('');
    setRecoveryInput('');
    setResetNewPassword('');
    setResetConfirmPassword('');
    setAuthEmail(
      nextRole === 'owner' ? 'owner@antimayatre.in' : 'dhananjaya.m.r479@gmail.com'
    );
  };

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      // Clipboard API may be unavailable in restricted iframes
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSuccess(null);
    const trimmedEmail = authEmail.trim();
    if (!trimmedEmail) {
      setAuthError(
        portalRole === 'owner'
          ? 'Please enter your registered Owner email address.'
          : 'Please enter your registered Staff email address.'
      );
      return;
    }

    setAuthSubmitting(true);
    try {
      const status = checkStaffEmailStatus(trimmedEmail, portalRole);
      if (status === 'needs_setup') {
        if (authPassword.length < 6) {
          setAuthError('Create a password of at least 6 characters.');
          return;
        }
        if (authPassword !== authConfirmPassword) {
          setAuthError('Passwords do not match. Please re-enter carefully.');
          return;
        }
        const res = await setupStaffPassword(trimmedEmail, authPassword, portalRole);
        if (!res.ok) {
          setAuthError(res.error || 'Could not activate account.');
          return;
        }
        if (res.recoveryKey) {
          setNewlyIssuedRecoveryKey(res.recoveryKey);
        }
        setAuthPassword('');
        setAuthConfirmPassword('');
        setActiveTab('enquiries');
        return;
      }

      const res = await loginStaff(trimmedEmail, authPassword, portalRole);
      if (!res.ok) {
        setAuthError(
          res.error ||
            (portalRole === 'owner'
              ? 'Invalid owner credentials.'
              : 'Invalid staff credentials.')
        );
        return;
      }
      setAuthPassword('');
      setAuthConfirmPassword('');
      setActiveTab('enquiries');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSuccess(null);

    const trimmedEmail = authEmail.trim();
    if (!trimmedEmail) {
      setAuthError('Please enter your registered account email.');
      return;
    }
    if (resetNewPassword.length < 6) {
      setAuthError('New password must be at least 6 characters long.');
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setAuthError('New password and confirmation do not match.');
      return;
    }

    setAuthSubmitting(true);
    try {
      if (portalRole === 'owner') {
        const res = await recoverOwnerPassword({
          email: trimmedEmail,
          recoveryKey: ownerHasKey ? recoveryInput : undefined,
          helplineVerification: ownerHasKey ? undefined : recoveryInput,
          newPassword: resetNewPassword,
        });
        if (!res.ok) {
          setAuthError(res.error || 'Owner password reset failed.');
          return;
        }
        if (res.newRecoveryKey) {
          setNewlyIssuedRecoveryKey(res.newRecoveryKey);
        }
        setRecoveryInput('');
        setResetNewPassword('');
        setResetConfirmPassword('');
        setAuthViewMode('signin');
        setAuthSuccess(
          'Owner password updated successfully. Please save your new Owner Recovery Key below and sign in with your new password.'
        );
      } else {
        const res = await recoverStaffPassword({
          email: trimmedEmail,
          resetCode: recoveryInput,
          newPassword: resetNewPassword,
        });
        if (!res.ok) {
          setAuthError(res.error || 'Staff password reset failed.');
          return;
        }
        setRecoveryInput('');
        setResetNewPassword('');
        setResetConfirmPassword('');
        setAuthViewMode('signin');
        setAuthSuccess(
          'Staff password updated successfully. You can now sign in with your new password.'
        );
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSaveService = (serviceId: string, fallbackEn: string, fallbackKn: string) => {
    const draft = serviceDrafts[serviceId];
    const nextEn = (draft?.en ?? fallbackEn).trim();
    const nextKn = (draft?.kn ?? fallbackKn).trim();
    if (!nextEn) return;
    updateServiceDescription(serviceId, nextEn, nextKn || fallbackKn);
    setSavedServiceId(serviceId);
    setTimeout(() => {
      setSavedServiceId((prev) => (prev === serviceId ? null : prev));
    }, 2000);
  };

  const handleAddGallery = (e: React.FormEvent) => {
    e.preventDefault();
    setGalFeedback(null);
    if (!galTitleEn.trim() || !galImage.trim()) {
      setGalFeedback({
        type: 'error',
        text: 'Please provide an English title and an image URL.',
      });
      return;
    }
    if (!isSafeImageUrl(galImage)) {
      setGalFeedback({
        type: 'error',
        text: 'Image URL must start with https://, http://, /src/assets/, or /assets/.',
      });
      return;
    }

    const label = GALLERY_CATEGORY_LABELS[galCategory];
    addGalleryItem({
      category: galCategory,
      categoryLabel: label,
      title: {
        en: galTitleEn.trim(),
        kn: galTitleKn.trim() || galTitleEn.trim(),
      },
      description: {
        en: galDescEn.trim() || 'ANTIMA YATRE Bengaluru ceremonial arrangement.',
        kn: galDescEn.trim() || 'ಅಂತಿಮ ಯಾತ್ರೆ ಬೆಂಗಳೂರು ಸೇವಾ ವ್ಯವಸ್ಥೆ.',
      },
      image: galImage.trim(),
      imageAlt: galTitleEn.trim(),
    });
    setGalTitleEn('');
    setGalTitleKn('');
    setGalDescEn('');
    setGalImage('');
    setGalFeedback({
      type: 'success',
      text: 'Gallery item added and saved to browser storage.',
    });
  };

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    setContactFeedback(null);
    if (!helplineDraft.trim() || !whatsappDraft.trim()) {
      setContactFeedback({
        type: 'error',
        text: 'Helpline and WhatsApp numbers are required.',
      });
      return;
    }
    if (!isSafeHttpUrl(mapsDraft)) {
      setContactFeedback({
        type: 'error',
        text: 'Please enter a valid https:// Google Maps link.',
      });
      return;
    }
    updateContact({
      helplineNumber: helplineDraft.trim(),
      whatsappNumber: whatsappDraft.trim(),
      mapsUrl: mapsDraft.trim(),
    });
    setContactFeedback({
      type: 'success',
      text: 'Contact settings updated across the public website.',
    });
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffFeedback(null);
    const res = await addStaffAccount({
      name: newStaffName,
      email: newStaffEmail,
      role: newStaffRole,
      password: newStaffPassword,
    });
    if (!res.ok) {
      setStaffFeedback({ type: 'error', text: res.error || 'Could not add staff member.' });
      return;
    }
    setNewStaffName('');
    setNewStaffEmail('');
    setNewStaffRole('staff');
    setNewStaffPassword('');
    setStaffFeedback({
      type: 'success',
      text: 'Staff member registered in browser local storage.',
    });
  };

  const handleResetStaffPassword = async (accountId: string) => {
    setStaffFeedback(null);
    const res = await resetStaffPassword(accountId, resetPasswordDraft);
    if (!res.ok) {
      setStaffFeedback({ type: 'error', text: res.error || 'Could not reset password.' });
      return;
    }
    setResettingAccountId(null);
    setResetPasswordDraft('');
    setStaffFeedback({
      type: 'success',
      text: 'Password updated successfully. Previous active sessions for that user were invalidated.',
    });
  };

  const handleIssueResetCode = async (accountId: string, email: string) => {
    setStaffFeedback(null);
    const res = await issueStaffResetCode(accountId);
    if (!res.ok || !res.resetCode || !res.expiresAt) {
      setStaffFeedback({
        type: 'error',
        text: res.error || 'Could not generate reset code.',
      });
      return;
    }
    setIssuedStaffResetCode({
      accountId,
      email,
      code: res.resetCode,
      expiresAt: res.expiresAt,
    });
    setStaffFeedback({
      type: 'success',
      text: `One-time 15-minute reset code generated for ${email}.`,
    });
  };

  const handleRegenerateOwnerKey = async () => {
    setStaffFeedback(null);
    const res = await regenerateOwnerRecoveryKey();
    if (!res.ok || !res.recoveryKey) {
      setStaffFeedback({
        type: 'error',
        text: res.error || 'Could not generate Owner Recovery Key.',
      });
      return;
    }
    setNewlyIssuedRecoveryKey(res.recoveryKey);
    setStaffFeedback({
      type: 'success',
      text: 'New Owner Recovery Key generated. Save it securely now.',
    });
  };

  const handleRemoveStaff = (accountId: string) => {
    setStaffFeedback(null);
    const res = removeStaffAccount(accountId);
    if (!res.ok) {
      setStaffFeedback({ type: 'error', text: res.error || 'Could not remove account.' });
      return;
    }
    setStaffFeedback({
      type: 'success',
      text: 'Staff account removed.',
    });
  };

  // =========================================================================
  // PRIVATE SIGN-IN / FIRST-TIME ACTIVATION / FORGOT PASSWORD VIEW
  // =========================================================================
  if (!currentStaff) {
    const isFirstTimeSetup = authViewMode === 'signin' && emailStatus === 'needs_setup';
    const isWrongRole = authViewMode === 'signin' && emailStatus === 'wrong_role';

    return (
      <div className="min-h-screen bg-[#0C1B33] text-on-primary flex flex-col justify-between px-4 py-10">
        <div className="max-w-md w-full mx-auto my-auto">
          <div className="mb-6 flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="inline-flex items-center gap-2 text-sm font-body font-semibold text-brushed-silver hover:text-secondary transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to Public Website</span>
            </button>
          </div>

          <div className="bg-[#132542] border border-secondary/35 rounded-lg p-7 md:p-8 shadow-xl flex flex-col gap-5">
            <div className="flex items-center gap-4 border-b border-outline/20 pb-5">
              <AntimaYatreEmblem className="w-14 h-14 border border-secondary/70 shrink-0" />
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-secondary">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  {portalRole === 'owner' ? 'Owner Portal' : 'Staff Portal'}
                </span>
                <h1 className="font-headline text-2xl font-semibold text-on-primary mt-0.5">
                  ANTIMA YATRE Access
                </h1>
              </div>
            </div>

            {/* Separate Owner Portal & Staff Portal Mode Selector */}
            <div
              role="tablist"
              aria-label="Portal Role Selection"
              className="grid grid-cols-2 gap-2 rounded-md bg-[#0C1B33] p-1 border border-outline/25"
            >
              <button
                type="button"
                role="tab"
                aria-selected={portalRole === 'owner'}
                onClick={() => handleSwitchPortalRole('owner')}
                className={`py-2 px-3 rounded text-xs font-semibold transition-colors ${
                  portalRole === 'owner'
                    ? 'bg-secondary text-on-secondary'
                    : 'text-brushed-silver hover:text-on-primary'
                }`}
              >
                Owner Portal
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={portalRole === 'staff'}
                onClick={() => handleSwitchPortalRole('staff')}
                className={`py-2 px-3 rounded text-xs font-semibold transition-colors ${
                  portalRole === 'staff'
                    ? 'bg-secondary text-on-secondary'
                    : 'text-brushed-silver hover:text-on-primary'
                }`}
              >
                Staff Portal
              </button>
            </div>

            {/* Show freshly issued Owner Recovery Key once after Forgot Password reset */}
            {newlyIssuedRecoveryKey && (
              <div className="rounded-md bg-emerald-950/60 border border-emerald-400/50 p-4 text-xs flex flex-col gap-2">
                <p className="font-semibold text-emerald-200">
                  Save Your Owner Recovery Key (Shown Once)
                </p>
                <div className="flex items-center justify-between gap-2 bg-[#0C1B33] rounded px-3 py-2 border border-emerald-400/30">
                  <code className="font-mono text-sm text-secondary font-bold tracking-wider">
                    {newlyIssuedRecoveryKey}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopyText(newlyIssuedRecoveryKey)}
                    className="inline-flex items-center gap-1 text-emerald-200 hover:text-white font-semibold"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{copiedKey ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="text-emerald-100/80">
                  Keep this key in a safe place. It is required for future Owner password resets.
                </p>
              </div>
            )}

            {authSuccess && (
              <div
                role="status"
                className="rounded border border-emerald-400/40 bg-emerald-950/50 px-3.5 py-2.5 text-xs font-medium text-emerald-200"
              >
                {authSuccess}
              </div>
            )}

            {/* =============================================================== */}
            {/* SIGN-IN / FIRST-TIME ACTIVATION FORM                            */}
            {/* =============================================================== */}
            {authViewMode === 'signin' ? (
              <>
                {isFirstTimeSetup && (
                  <div className="rounded-md bg-secondary/15 border border-secondary/40 px-4 py-3 text-xs text-on-primary leading-relaxed">
                    <p className="font-semibold text-secondary mb-0.5">
                      First-Time Password Setup
                    </p>
                    <p className="text-brushed-silver">
                      Set your personal password for{' '}
                      <span className="text-on-primary font-semibold">{authEmail.trim()}</span> to
                      activate {portalRole === 'owner' ? 'Owner' : 'Staff'} access on this browser.
                    </p>
                  </div>
                )}

                {isWrongRole && (
                  <div className="rounded-md bg-amber-950/60 border border-amber-400/40 px-4 py-3 text-xs text-amber-100 leading-relaxed">
                    {portalRole === 'owner'
                      ? 'This email is registered as a Staff Coordinator. Switch to the Staff Portal tab above to sign in.'
                      : 'This email is registered as an Owner account. Switch to the Owner Portal tab above to sign in.'}
                  </div>
                )}

                <form onSubmit={handleAuthSubmit} className="flex flex-col gap-4" noValidate>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-body text-sm font-semibold text-on-primary">
                      {portalRole === 'owner' ? 'Owner Email' : 'Staff Email'}
                    </span>
                    <input
                      type="email"
                      autoComplete="username"
                      value={authEmail}
                      onChange={(e) => {
                        setAuthEmail(e.target.value);
                        setAuthError(null);
                      }}
                      placeholder={
                        portalRole === 'owner'
                          ? 'owner@antimayatre.in'
                          : 'dhananjaya.m.r479@gmail.com'
                      }
                      className="w-full rounded border border-outline/30 bg-[#0C1B33] px-4 py-2.5 font-body text-sm text-on-primary placeholder:text-brushed-silver/50 focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/25"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-body text-sm font-semibold text-on-primary">
                      {isFirstTimeSetup ? 'Create Password (min. 6 characters)' : 'Password'}
                    </span>
                    <div className="relative flex items-center">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={isFirstTimeSetup ? 'new-password' : 'current-password'}
                        value={authPassword}
                        onChange={(e) => {
                          setAuthPassword(e.target.value);
                          setAuthError(null);
                        }}
                        placeholder={isFirstTimeSetup ? 'Enter new password' : 'Enter password'}
                        className="w-full rounded border border-outline/30 bg-[#0C1B33] pl-4 pr-11 py-2.5 font-body text-sm text-on-primary placeholder:text-brushed-silver/50 focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/25"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 text-brushed-silver hover:text-secondary"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </label>

                  {isFirstTimeSetup && (
                    <label className="flex flex-col gap-1.5">
                      <span className="font-body text-sm font-semibold text-on-primary">
                        Confirm Password
                      </span>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={authConfirmPassword}
                        onChange={(e) => {
                          setAuthConfirmPassword(e.target.value);
                          setAuthError(null);
                        }}
                        placeholder="Re-enter password"
                        className="w-full rounded border border-outline/30 bg-[#0C1B33] px-4 py-2.5 font-body text-sm text-on-primary placeholder:text-brushed-silver/50 focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/25"
                      />
                    </label>
                  )}

                  {authError && (
                    <p
                      role="alert"
                      className="rounded border border-red-400/40 bg-red-950/60 px-3.5 py-2.5 text-xs font-medium text-red-200"
                    >
                      {authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={authSubmitting}
                    className="mt-1 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-secondary text-on-secondary font-body font-semibold text-sm transition-opacity hover:opacity-90 disabled:opacity-60"
                  >
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {authSubmitting
                        ? 'Verifying...'
                        : isFirstTimeSetup
                          ? 'Set Password & Sign In'
                          : portalRole === 'owner'
                            ? 'Sign In to Owner Portal'
                            : 'Sign In to Staff Portal'}
                    </span>
                  </button>

                  {!isFirstTimeSetup && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthViewMode('forgot');
                          setAuthError(null);
                          setAuthSuccess(null);
                          setRecoveryInput('');
                          setResetNewPassword('');
                          setResetConfirmPassword('');
                        }}
                        className="text-xs font-semibold text-secondary hover:underline"
                      >
                        Forgot Password?
                      </button>
                    </div>
                  )}
                </form>
              </>
            ) : (
              /* =============================================================== */
              /* VERIFIED FORGOT PASSWORD RECOVERY FORM                          */
              /* =============================================================== */
              <form
                onSubmit={handleForgotPasswordSubmit}
                className="flex flex-col gap-4"
                noValidate
              >
                <div className="rounded-md bg-[#0C1B33] border border-secondary/35 px-4 py-3 text-xs text-brushed-silver leading-relaxed">
                  <p className="font-semibold text-secondary mb-1">
                    {portalRole === 'owner'
                      ? 'Owner Password Recovery'
                      : 'Staff Coordinator Password Recovery'}
                  </p>
                  {portalRole === 'owner' ? (
                    ownerHasKey ? (
                      <p>
                        Enter your saved <strong className="text-on-primary">Owner Recovery Key</strong>{' '}
                        to set a new password without deleting any accounts or enquiry records.
                      </p>
                    ) : (
                      <p>
                        Verify the last 5 digits (or full number) of the registered ANTIMA YATRE
                        helpline to set a new Owner password and generate your Recovery Key.
                      </p>
                    )
                  ) : (
                    <p>
                      Enter the single-use <strong className="text-on-primary">Reset Code</strong>{' '}
                      generated by the Owner under Manage Staff to set a new password.
                    </p>
                  )}
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="font-body text-sm font-semibold text-on-primary">
                    {portalRole === 'owner' ? 'Owner Email' : 'Staff Email'}
                  </span>
                  <input
                    type="email"
                    value={authEmail}
                    onChange={(e) => {
                      setAuthEmail(e.target.value);
                      setAuthError(null);
                    }}
                    placeholder={
                      portalRole === 'owner'
                        ? 'owner@antimayatre.in'
                        : 'dhananjaya.m.r479@gmail.com'
                    }
                    className="w-full rounded border border-outline/30 bg-[#0C1B33] px-4 py-2.5 font-body text-sm text-on-primary placeholder:text-brushed-silver/50 focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/25"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-body text-sm font-semibold text-on-primary">
                    {portalRole === 'owner'
                      ? ownerHasKey
                        ? 'Owner Recovery Key'
                        : 'Registered Helpline Verification (Last 5 Digits)'
                      : 'Owner-Issued One-Time Reset Code'}
                  </span>
                  <input
                    type="text"
                    value={recoveryInput}
                    onChange={(e) => {
                      setRecoveryInput(e.target.value);
                      setAuthError(null);
                    }}
                    placeholder={
                      portalRole === 'owner'
                        ? ownerHasKey
                          ? 'AY-XXXX-XXXX-XXXX'
                          : 'Enter last 5 digits of helpline'
                        : 'XXXX-XXXX'
                    }
                    className="w-full rounded border border-outline/30 bg-[#0C1B33] px-4 py-2.5 font-body text-sm text-on-primary placeholder:text-brushed-silver/50 focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/25"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-body text-sm font-semibold text-on-primary">
                    New Password (min. 6 characters)
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={resetNewPassword}
                    onChange={(e) => {
                      setResetNewPassword(e.target.value);
                      setAuthError(null);
                    }}
                    placeholder="Enter new password"
                    className="w-full rounded border border-outline/30 bg-[#0C1B33] px-4 py-2.5 font-body text-sm text-on-primary placeholder:text-brushed-silver/50 focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/25"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-body text-sm font-semibold text-on-primary">
                    Confirm New Password
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={resetConfirmPassword}
                    onChange={(e) => {
                      setResetConfirmPassword(e.target.value);
                      setAuthError(null);
                    }}
                    placeholder="Re-enter new password"
                    className="w-full rounded border border-outline/30 bg-[#0C1B33] px-4 py-2.5 font-body text-sm text-on-primary placeholder:text-brushed-silver/50 focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/25"
                  />
                </label>

                {authError && (
                  <p
                    role="alert"
                    className="rounded border border-red-400/40 bg-red-950/60 px-3.5 py-2.5 text-xs font-medium text-red-200"
                  >
                    {authError}
                  </p>
                )}

                <div className="flex flex-col gap-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={authSubmitting}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-secondary text-on-secondary font-body font-semibold text-sm transition-opacity hover:opacity-90 disabled:opacity-60"
                  >
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                    <span>{authSubmitting ? 'Updating...' : 'Verify & Reset Password'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthViewMode('signin');
                      setAuthError(null);
                    }}
                    className="w-full py-2 text-xs font-semibold text-brushed-silver hover:text-secondary transition-colors"
                  >
                    Back to Sign In
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-brushed-silver/60 mt-8">
          ANTIMA YATRE Bengaluru · Browser-Local Owner &amp; Staff Portal
        </p>
      </div>
    );
  }

  // =========================================================================
  // AUTHENTICATED OWNER / STAFF DASHBOARD
  // =========================================================================
  const isOwner = currentStaff.role === 'owner';

  const tabs: { id: DashboardTab; label: string; icon: React.ReactNode }[] = [
    {
      id: 'enquiries',
      label: `Enquiries (${enquiries.length})`,
      icon: <ClipboardList className="w-4 h-4" aria-hidden="true" />,
    },
    {
      id: 'services',
      label: 'Services',
      icon: <Wrench className="w-4 h-4" aria-hidden="true" />,
    },
    {
      id: 'gallery',
      label: 'Gallery',
      icon: <ImageIcon className="w-4 h-4" aria-hidden="true" />,
    },
    {
      id: 'contact',
      label: 'Contact Settings',
      icon: <Settings className="w-4 h-4" aria-hidden="true" />,
    },
  ];

  if (isOwner) {
    tabs.push({
      id: 'staff',
      label: `Manage Staff (${staffAccounts.length})`,
      icon: <Users className="w-4 h-4" aria-hidden="true" />,
    });
  }

  const effectiveTab: DashboardTab = !isOwner && activeTab === 'staff' ? 'enquiries' : activeTab;

  return (
    <div className="min-h-screen bg-surface text-on-surface font-body flex flex-col">
      {/* Staff Top Header */}
      <header className="sticky top-0 z-40 bg-[#0C1B33] text-on-primary border-b border-outline/20">
        <div className="max-w-7xl mx-auto px-4 lg:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AntimaYatreEmblem className="w-11 h-11 border border-secondary/70" />
            <div>
              <h1 className="font-headline text-xl font-semibold text-on-primary leading-tight">
                {isOwner ? 'ANTIMA YATRE Owner Portal' : 'ANTIMA YATRE Staff Portal'}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-brushed-silver mt-0.5">
                <span>{currentStaff.name}</span>
                <span>·</span>
                <span className="text-on-primary/90">{currentStaff.email}</span>
                <span className="px-2 py-0.5 rounded bg-secondary/20 border border-secondary/50 text-secondary font-semibold uppercase tracking-wide text-[11px]">
                  {isOwner ? 'Owner' : 'Staff Coordinator'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded border border-outline/40 text-on-primary hover:border-secondary hover:text-secondary text-xs font-semibold transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>View Public Site</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setNewlyIssuedRecoveryKey(null);
                logoutStaff();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded bg-secondary text-on-secondary text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 lg:px-6 py-8 flex flex-col gap-8">
        {/* One-time Owner Recovery Key Banner */}
        {isOwner && newlyIssuedRecoveryKey && (
          <div className="bg-[#0C1B33] text-on-primary border border-secondary rounded-md p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-col gap-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-secondary">
                Save Your Owner Recovery Key (Shown Once)
              </p>
              <p className="text-sm text-brushed-silver">
                Store this key safely to recover Owner Portal access via Forgot Password if needed:
              </p>
              <code className="font-mono text-base font-bold text-secondary tracking-wider">
                {newlyIssuedRecoveryKey}
              </code>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopyText(newlyIssuedRecoveryKey)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-secondary text-on-secondary text-xs font-semibold hover:opacity-90"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{copiedKey ? 'Copied' : 'Copy Key'}</span>
              </button>
              <button
                type="button"
                onClick={() => setNewlyIssuedRecoveryKey(null)}
                className="px-3.5 py-2 rounded border border-outline/40 text-xs font-semibold text-brushed-silver hover:text-white"
              >
                I Saved It
              </button>
            </div>
          </div>
        )}

        {/* KPI Overview */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-surface-container-low border border-outline rounded-md p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
              Pending Calls
            </p>
            <p className="font-headline text-3xl font-semibold text-primary mt-1 tabular-nums">
              {pendingCallsCount}
            </p>
          </div>
          <div className="bg-surface-container-low border border-outline rounded-md p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
              Total Enquiries
            </p>
            <p className="font-headline text-3xl font-semibold text-primary mt-1 tabular-nums">
              {enquiries.length}
            </p>
          </div>
          <div className="bg-surface-container-low border border-outline rounded-md p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
              Active Services
            </p>
            <p className="font-headline text-3xl font-semibold text-primary mt-1 tabular-nums">
              {services.length}
            </p>
          </div>
          <div className="bg-surface-container-low border border-outline rounded-md p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
              Gallery Items
            </p>
            <p className="font-headline text-3xl font-semibold text-primary mt-1 tabular-nums">
              {gallery.length}
            </p>
          </div>
        </section>

        {/* Tab Navigation */}
        <div
          role="tablist"
          aria-label="Staff Dashboard Sections"
          className="flex flex-wrap items-center gap-2 border-b border-outline pb-3"
        >
          {tabs.map((tab) => {
            const selected = effectiveTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded font-body text-sm font-semibold transition-colors ${
                  selected
                    ? 'bg-primary text-secondary'
                    : 'bg-surface-container-low text-on-surface border border-outline hover:bg-surface-container'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* ================================================================= */}
        {/* TAB 1: ENQUIRIES                                                  */}
        {/* ================================================================= */}
        {effectiveTab === 'enquiries' && (
          <section className="flex flex-col gap-5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search
                  className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by name, phone, area, or #AY ID..."
                  className="w-full rounded border border-outline bg-surface-container-low pl-10 pr-4 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-on-surface-variant">
                  Filter Status:
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'ALL' | EnquiryStatus)}
                  className="rounded border border-outline bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="ALL">All Statuses</option>
                  {ENQUIRY_STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredEnquiries.length === 0 ? (
              <div className="bg-surface-container-low border border-outline rounded-md p-8 text-center text-sm text-on-surface-variant">
                No enquiries match your current filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {filteredEnquiries.map((item) => {
                  const whatsappFollowUp = formatWhatsAppHref(
                    item.phone,
                    `Namaste ${item.customerName}, this is ANTIMA YATRE Bengaluru regarding your enquiry ${item.id} (${item.requiredService}). Our coordinator is ready to assist you.`
                  );

                  return (
                    <article
                      key={item.id}
                      className="bg-surface-container-low border border-outline rounded-md p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                    >
                      <div className="flex flex-col gap-2 flex-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-primary text-secondary">
                            {item.id}
                          </span>
                          <h2 className="font-headline text-lg font-semibold text-on-surface">
                            {item.customerName}
                          </h2>
                          <span
                            className={`text-xs font-semibold px-2.5 py-0.5 rounded border ${getStatusBadgeClasses(
                              item.status
                            )}`}
                          >
                            {item.status}
                          </span>
                          <span className="text-xs text-on-surface-variant">
                            · {item.createdAt}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm text-on-surface-variant">
                          <p>
                            <span className="font-semibold text-on-surface">Service:</span>{' '}
                            {item.requiredService}
                          </p>
                          <p>
                            <span className="font-semibold text-on-surface">Tradition:</span>{' '}
                            {item.tradition}
                          </p>
                          <p>
                            <span className="font-semibold text-on-surface">Area:</span>{' '}
                            {item.location}
                          </p>
                        </div>

                        {(item.preferredDateTime || item.notes) && (
                          <div className="text-xs text-on-surface-variant bg-surface border border-outline-variant rounded px-3 py-2 flex flex-col gap-1">
                            {item.preferredDateTime && (
                              <p>
                                <span className="font-semibold text-on-surface">
                                  Preferred Time:
                                </span>{' '}
                                {item.preferredDateTime.replace('T', ' ')}
                              </p>
                            )}
                            {item.notes && (
                              <p>
                                <span className="font-semibold text-on-surface">Notes:</span>{' '}
                                {item.notes}
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap lg:flex-col items-stretch gap-2.5 lg:w-56 shrink-0">
                        <select
                          aria-label={`Update status for ${item.customerName}`}
                          value={item.status}
                          onChange={(e) =>
                            updateEnquiryStatus(item.id, e.target.value as EnquiryStatus)
                          }
                          className="rounded border border-outline bg-surface px-3 py-2 text-xs font-semibold text-on-surface focus:border-primary focus:outline-none"
                        >
                          {ENQUIRY_STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        <div className="grid grid-cols-2 gap-2">
                          <a
                            href={formatTelHref(item.phone)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-primary text-on-primary text-xs font-semibold hover:opacity-90 transition-opacity"
                          >
                            <Phone className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
                            <span>Call</span>
                          </a>
                          <a
                            href={whatsappFollowUp}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-secondary text-on-secondary text-xs font-semibold hover:opacity-90 transition-opacity"
                          >
                            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>WhatsApp</span>
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ================================================================= */}
        {/* TAB 2: SERVICES EDITOR                                            */}
        {/* ================================================================= */}
        {effectiveTab === 'services' && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {services.map((srv) => {
              const draft = serviceDrafts[srv.id] ?? {
                en: srv.description.en,
                kn: srv.description.kn,
              };
              const isSaved = savedServiceId === srv.id;

              return (
                <article
                  key={srv.id}
                  className="bg-surface-container-low border border-outline rounded-md p-5 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-outline-variant pb-2">
                    <div>
                      <h2 className="font-headline text-lg font-semibold text-on-surface">
                        {srv.name.en}
                      </h2>
                      <p className="text-xs text-on-surface-variant">{srv.name.kn}</p>
                    </div>
                    <span className="text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-surface-container text-on-surface-variant">
                      {srv.categoryId}
                    </span>
                  </div>

                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-on-surface">
                      English Description
                    </span>
                    <textarea
                      rows={3}
                      value={draft.en}
                      onChange={(e) =>
                        setServiceDrafts((prev) => ({
                          ...prev,
                          [srv.id]: { ...draft, en: e.target.value },
                        }))
                      }
                      className="w-full rounded border border-outline bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-on-surface">
                      Kannada Description (ಕನ್ನಡ)
                    </span>
                    <textarea
                      rows={2}
                      value={draft.kn}
                      onChange={(e) =>
                        setServiceDrafts((prev) => ({
                          ...prev,
                          [srv.id]: { ...draft, kn: e.target.value },
                        }))
                      }
                      className="w-full rounded border border-outline bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                  </label>

                  <div className="flex items-center justify-between pt-1">
                    {isSaved ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-success">
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        Saved to local storage
                      </span>
                    ) : (
                      <span className="text-xs text-on-surface-variant">
                        Updates appear immediately on the public Services page.
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        handleSaveService(srv.id, srv.description.en, srv.description.kn)
                      }
                      className="px-4 py-2 rounded bg-primary text-secondary text-xs font-semibold hover:opacity-90 transition-opacity"
                    >
                      Save Changes
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {/* ================================================================= */}
        {/* TAB 3: GALLERY MANAGER                                            */}
        {/* ================================================================= */}
        {effectiveTab === 'gallery' && (
          <section className="flex flex-col gap-6">
            <form
              onSubmit={handleAddGallery}
              className="bg-surface-container-low border border-outline rounded-md p-6 grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              <div className="md:col-span-2 border-b border-outline-variant pb-3">
                <h2 className="font-headline text-xl font-semibold text-on-surface">
                  Add Gallery Photo
                </h2>
                <p className="text-xs text-on-surface-variant">
                  New gallery items are stored locally in this browser and appear on the Gallery
                  page immediately.
                </p>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">Category</span>
                <select
                  value={galCategory}
                  onChange={(e) =>
                    setGalCategory(e.target.value as Exclude<GalleryCategoryId, 'all'>)
                  }
                  className="rounded border border-outline bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="transportation">Transportation</option>
                  <option value="pooja">Pooja Samagri</option>
                  <option value="pallakki">Pallakki Decorations</option>
                  <option value="cremation">Cremation Facilities</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">Image URL</span>
                <input
                  type="text"
                  value={galImage}
                  onChange={(e) => setGalImage(e.target.value)}
                  placeholder="https://... or /src/assets/images/..."
                  className="rounded border border-outline bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">Title (English)</span>
                <input
                  type="text"
                  value={galTitleEn}
                  onChange={(e) => setGalTitleEn(e.target.value)}
                  placeholder="e.g. Decorated Ceremonial Vehicle"
                  className="rounded border border-outline bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">
                  Title (Kannada - Optional)
                </span>
                <input
                  type="text"
                  value={galTitleKn}
                  onChange={(e) => setGalTitleKn(e.target.value)}
                  placeholder="ಕನ್ನಡ ಶೀರ್ಷಿಕೆ"
                  className="rounded border border-outline bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </label>

              <label className="md:col-span-2 flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">Short Description</span>
                <input
                  type="text"
                  value={galDescEn}
                  onChange={(e) => setGalDescEn(e.target.value)}
                  placeholder="Brief respectful caption for families"
                  className="rounded border border-outline bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </label>

              {galFeedback && (
                <p
                  className={`md:col-span-2 text-xs font-semibold ${
                    galFeedback.type === 'error' ? 'text-error' : 'text-success'
                  }`}
                >
                  {galFeedback.text}
                </p>
              )}

              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-secondary text-on-secondary text-sm font-semibold hover:opacity-90 transition-opacity"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Add Gallery Item</span>
                </button>
              </div>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {gallery.map((item) => (
                <article
                  key={item.id}
                  className="bg-surface-container-low border border-outline rounded-md overflow-hidden flex flex-col"
                >
                  <SafeImage
                    src={item.image}
                    alt={item.imageAlt}
                    className="w-full h-44 object-cover"
                  />
                  <div className="p-4 flex flex-col gap-2 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold text-secondary uppercase">
                          {item.categoryLabel.en}
                        </span>
                        <h3 className="font-headline text-base font-semibold text-on-surface">
                          {item.title.en}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeGalleryItem(item.id)}
                        aria-label={`Remove ${item.title.en}`}
                        className="p-1.5 rounded text-on-surface-variant hover:text-error hover:bg-surface-container transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-on-surface-variant leading-relaxed">
                      {item.description.en}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* ================================================================= */}
        {/* TAB 4: CONTACT SETTINGS                                           */}
        {/* ================================================================= */}
        {effectiveTab === 'contact' && (
          <section className="max-w-2xl">
            <form
              onSubmit={handleSaveContact}
              className="bg-surface-container-low border border-outline rounded-md p-6 flex flex-col gap-4"
            >
              <div className="border-b border-outline-variant pb-3">
                <h2 className="font-headline text-xl font-semibold text-on-surface">
                  Helpline, WhatsApp &amp; Office Location
                </h2>
                <p className="text-xs text-on-surface-variant mt-1">
                  Changes apply immediately to the navbar, footer, contact page, and WhatsApp
                  enquiry links.
                </p>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">
                  24/7 Helpline Number (Call)
                </span>
                <input
                  type="tel"
                  value={helplineDraft}
                  onChange={(e) => setHelplineDraft(e.target.value)}
                  className="rounded border border-outline bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">
                  WhatsApp Number (Enquiry Dispatch)
                </span>
                <input
                  type="tel"
                  value={whatsappDraft}
                  onChange={(e) => setWhatsappDraft(e.target.value)}
                  className="rounded border border-outline bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">Google Maps URL</span>
                <input
                  type="url"
                  value={mapsDraft}
                  onChange={(e) => setMapsDraft(e.target.value)}
                  className="rounded border border-outline bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </label>

              {contactFeedback && (
                <p
                  className={`text-xs font-semibold ${
                    contactFeedback.type === 'error' ? 'text-error' : 'text-success'
                  }`}
                >
                  {contactFeedback.text}
                </p>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded bg-secondary text-on-secondary text-sm font-semibold hover:opacity-90 transition-opacity"
                >
                  Save Contact Settings
                </button>
              </div>
            </form>
          </section>
        )}

        {/* ================================================================= */}
        {/* TAB 5: MANAGE STAFF (OWNER ONLY)                                  */}
        {/* ================================================================= */}
        {effectiveTab === 'staff' && isOwner && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Existing Registered Staff List */}
            <div className="lg:col-span-7 flex flex-col gap-4">
              <div className="bg-surface-container-low border border-outline rounded-md p-6 flex flex-col gap-4">
                <div className="border-b border-outline-variant pb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-headline text-xl font-semibold text-on-surface">
                      Registered Staff Accounts
                    </h2>
                    <p className="text-xs text-on-surface-variant mt-1">
                      Only the Owner can register staff, issue one-time reset codes, reset
                      passwords, or revoke access.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRegenerateOwnerKey}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-primary text-primary text-xs font-semibold hover:bg-surface-container transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Rotate Owner Recovery Key</span>
                  </button>
                </div>

                {staffFeedback && (
                  <p
                    className={`text-xs font-semibold px-3 py-2 rounded border ${
                      staffFeedback.type === 'error'
                        ? 'text-error bg-red-50 border-red-200'
                        : 'text-success bg-emerald-50 border-emerald-200'
                    }`}
                  >
                    {staffFeedback.text}
                  </p>
                )}

                {issuedStaffResetCode && (
                  <div className="rounded-md bg-[#0C1B33] text-on-primary border border-secondary p-4 flex flex-col gap-2 text-xs">
                    <p className="font-semibold text-secondary">
                      One-Time Staff Reset Code for {issuedStaffResetCode.email}
                    </p>
                    <div className="flex items-center justify-between gap-2 bg-[#132542] rounded px-3 py-2 border border-secondary/40">
                      <code className="font-mono text-sm font-bold text-secondary tracking-wider">
                        {issuedStaffResetCode.code}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopyText(issuedStaffResetCode.code)}
                        className="inline-flex items-center gap-1 text-on-primary hover:text-secondary font-semibold"
                      >
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{copiedKey ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <p className="text-brushed-silver">
                      Share this single-use code with the coordinator. Valid for 15 minutes via the
                      Staff Portal &ldquo;Forgot Password?&rdquo; form.
                    </p>
                  </div>
                )}

                <div className="flex flex-col gap-3">
                  {staffAccounts.map((acc) => {
                    const isSelf = acc.id === currentStaff.id;
                    const isResetting = resettingAccountId === acc.id;

                    return (
                      <div
                        key={acc.id}
                        className="rounded border border-outline bg-surface p-4 flex flex-col gap-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-body font-semibold text-sm text-on-surface">
                                {acc.name}
                              </h3>
                              <span
                                className={`text-[11px] font-semibold uppercase px-2 py-0.5 rounded ${
                                  acc.role === 'owner'
                                    ? 'bg-primary text-secondary'
                                    : 'bg-surface-container text-on-surface-variant'
                                }`}
                              >
                                {acc.role === 'owner' ? 'Owner' : 'Staff Coordinator'}
                              </span>
                              {isSelf && (
                                <span className="text-[11px] font-semibold text-success">
                                  (You)
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-on-surface-variant mt-0.5">{acc.email}</p>
                            <p className="text-[11px] text-on-surface-variant/80 mt-1">
                              {acc.createdAt} ·{' '}
                              {acc.passwordHash
                                ? 'Password active'
                                : 'First-time password setup pending'}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {acc.role === 'staff' && (
                              <button
                                type="button"
                                onClick={() => handleIssueResetCode(acc.id, acc.email)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-secondary bg-secondary/15 text-xs font-semibold text-on-surface hover:bg-secondary/25 transition-colors"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Issue Reset Code</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setResettingAccountId(isResetting ? null : acc.id);
                                setResetPasswordDraft('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-outline text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors"
                            >
                              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Set Password</span>
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => handleRemoveStaff(acc.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-outline text-xs font-semibold text-error hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Remove</span>
                            </button>
                          </div>
                        </div>

                        {isResetting && (
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-outline-variant">
                            <input
                              type="password"
                              value={resetPasswordDraft}
                              onChange={(e) => setResetPasswordDraft(e.target.value)}
                              placeholder="New password (min. 6 chars)"
                              className="flex-1 rounded border border-outline bg-surface-container-low px-3 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleResetStaffPassword(acc.id)}
                              className="px-3.5 py-1.5 rounded bg-primary text-secondary text-xs font-semibold hover:opacity-90"
                            >
                              Update Password
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Add New Staff Form */}
            <div className="lg:col-span-5">
              <form
                onSubmit={handleAddStaff}
                className="bg-surface-container-low border border-outline rounded-md p-6 flex flex-col gap-4"
              >
                <div className="border-b border-outline-variant pb-3">
                  <h2 className="font-headline text-xl font-semibold text-on-surface">
                    Register New Staff
                  </h2>
                  <p className="text-xs text-on-surface-variant mt-1">
                    Leave password blank to let the new coordinator set their own password on first
                    sign-in.
                  </p>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-on-surface">Full Name</span>
                  <input
                    type="text"
                    value={newStaffName}
                    onChange={(e) => setNewStaffName(e.target.value)}
                    placeholder="e.g. Mahesh Kumar"
                    className="rounded border border-outline bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-on-surface">Email Address</span>
                  <input
                    type="email"
                    value={newStaffEmail}
                    onChange={(e) => setNewStaffEmail(e.target.value)}
                    placeholder="coordinator@antimayatre.in"
                    className="rounded border border-outline bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-on-surface">Role</span>
                  <select
                    value={newStaffRole}
                    onChange={(e) => setNewStaffRole(e.target.value as StaffRole)}
                    className="rounded border border-outline bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                  >
                    <option value="staff">Staff Coordinator</option>
                    <option value="owner">Owner (Full Access)</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-on-surface">
                    Initial Password (Optional, min. 6 chars)
                  </span>
                  <input
                    type="password"
                    value={newStaffPassword}
                    onChange={(e) => setNewStaffPassword(e.target.value)}
                    placeholder="Optional initial password"
                    className="rounded border border-outline bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </label>

                <button
                  type="submit"
                  className="mt-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-secondary text-on-secondary text-sm font-semibold hover:opacity-90 transition-opacity"
                >
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>Register Staff Account</span>
                </button>
              </form>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
