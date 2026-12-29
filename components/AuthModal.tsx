import React, { useState, useEffect, useRef } from 'react';
import { X, User, ChefHat, ShieldCheck, MapPin, Eye, EyeOff, Smartphone, Sparkles, ShoppingBag, Lock, ArrowLeft } from 'lucide-react';
import { AppUser, UserAddress, Chef } from '../types';
import { auth, db, isFirebaseConfigured } from '../firebase';
import { ADMIN_EMAIL, isAdminEmail } from '../adminConfig';
import { collection, getDocs, query, where } from 'firebase/firestore';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
} from 'firebase/auth';
import { ImagePickerBox } from './ImagePickerBox';
import { LegalConsentModal, MESA_LEGAL_POLICY_VERSION } from './LegalConsentModal';
import { UK_CITIES, findUkCity, isUkLocation } from './italianTerritoryData';
import { sanitizeInputLive, sanitizeText, TEXT_LIMITS } from '../utils/sanitize';
import { useLanguage } from '../utils/i18n';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  registeredUsers: AppUser[];
  chefs?: Chef[];
  initialRole?: 'client' | 'chef' | 'admin';
  onLoginSuccess: (user: AppUser, isNewRegistration?: boolean) => void;
  onRegisterUser: (user: AppUser) => Promise<void> | void;
  onOpenOnboarding?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ 
  isOpen, 
  onClose, 
  registeredUsers,
  chefs = [],
  initialRole,
  onLoginSuccess,
  onRegisterUser,
  onOpenOnboarding
}) => {
  const { tr } = useLanguage();
  const [role, setRole] = useState<'client' | 'chef' | 'admin'>(initialRole || 'client');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  
  // Basic Fields
  const [name, setName] = useState('');
  const [lastName, setLastName] = useState('');
  const [brandName, setBrandName] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  
  // Address block for registration
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [zip, setZip] = useState('');
  
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [liabilityAccepted, setLiabilityAccepted] = useState(false);
  const [chefIndependentAccepted, setChefIndependentAccepted] = useState(false);
  const [isLegalModalOpen, setIsLegalModalOpen] = useState(false);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (initialRole) {
        setRole(initialRole);
        setMode('login');
        if (initialRole === 'admin') {
          setEmail('');
        } else {
          setEmail(prev => (prev === ADMIN_EMAIL ? '' : prev));
        }
      }
      setErrorMsg('');
      setIsSubmitting(false);
      setPrivacyAccepted(false);
      setLiabilityAccepted(false);
      setChefIndependentAccepted(false);
    }
  }, [isOpen, initialRole]);

  useEffect(() => {
    if (isOpen && scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [isOpen, role, mode]);

  if (!isOpen) return null;

  // Map Firebase Auth error codes to friendly messages
  const translateAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    switch (code) {
      case 'auth/user-not-found':
        return tr('Nessun account trovato con questa email. Registrati per iniziare!', 'No account found with this email. Sign up to get started!');
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return tr('La password inserita non è corretta. Riprova.', 'Incorrect email or password. Please try again.');
      case 'auth/email-already-in-use':
        return tr('Questa email è già registrata su MESA.', 'This email is already registered on MESA.');
      case 'auth/invalid-email':
        return tr('Indirizzo email non valido. Controlla e riprova.', 'Invalid email address. Please check and try again.');
      case 'auth/weak-password':
        return tr('Password troppo debole: usa almeno 6 caratteri.', 'Password too weak: use at least 6 characters.');
      case 'auth/network-request-failed':
        return tr('Errore di rete. Controlla la connessione e riprova.', 'Network error. Please check your connection and try again.');
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        return tr('Accesso con Google annullato.', 'Google sign-in was cancelled.');
      case 'auth/account-exists-with-different-credential':
        return tr('Esiste già un account con questa email usando un altro metodo di accesso.', 'An account already exists with this email using a different sign-in method.');
      case 'auth/operation-not-allowed':
      case 'auth/admin-restricted-operation':
        return tr('Accesso Email/Password gestito tramite profilo MESA.', 'Email/Password sign-in is managed via your MESA profile.');
      default:
        return tr('Si è verificato un errore. Riprova.', 'An error occurred. Please try again.');
    }
  };

  // Build an AppUser record from a Firebase Auth user
  const buildUserFromFirebase = (
    fbUser: { uid: string; email?: string | null; displayName?: string | null; photoURL?: string | null },
    targetRole: 'client' | 'chef' | 'admin'
  ): AppUser => {
    const displayName = fbUser.displayName || '';
    const [fbName, ...fbLastNameParts] = displayName.split(' ');
    return {
      id: `usr-${fbUser.uid.slice(0, 6).toUpperCase()}`,
      authUid: fbUser.uid,
      name: sanitizeText(fbName.trim() || 'User', TEXT_LIMITS.USER_NAME),
      lastName: sanitizeText(fbLastNameParts.join(' ').trim() || 'Mesa', TEXT_LIMITS.USER_NAME),
      email: (fbUser.email || email).trim().toLowerCase(),
      ...(fbUser.photoURL ? { avatarUrl: fbUser.photoURL } : {}),
      role: targetRole === 'admin' ? 'client' : targetRole,
      addresses: [],
      createdAt: new Date().toLocaleDateString('en-GB'),
    };
  };

  const findExistingFirestoreUser = async (
    fbUid: string,
    fbEmail: string
  ): Promise<AppUser | undefined> => {
    const localMatch = registeredUsers.find(
      u => u.authUid === fbUid || u.email.trim().toLowerCase() === fbEmail
    );
    if (localMatch && (localMatch.addresses?.length > 0 || localMatch.authUid === fbUid)) {
      return localMatch;
    }
    if (!isFirebaseConfigured || !db) return localMatch;
    try {
      const uidSnap = await getDocs(query(collection(db, 'users'), where('authUid', '==', fbUid)));
      if (!uidSnap.empty) {
        return uidSnap.docs[0].data() as AppUser;
      }
      if (fbEmail) {
        const emailSnap = await getDocs(query(collection(db, 'users'), where('email', '==', fbEmail)));
        if (!emailSnap.empty) {
          return emailSnap.docs[0].data() as AppUser;
        }
      }
    } catch {
      // Fallback to localMatch if offline or restricted
    }
    return localMatch;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);

    const normalizedInputEmail = email.trim().toLowerCase();

    try {
      if (mode === 'login') {
        // 1) Try Firebase Auth first if configured, falling back cleanly if Email/Password isn't enabled or user is in Firestore
        if (isFirebaseConfigured && auth) {
          try {
            const cred = await signInWithEmailAndPassword(auth, normalizedInputEmail, password);
            const credEmail = (cred.user.email || normalizedInputEmail).trim().toLowerCase();
            if (isAdminEmail(credEmail)) {
              // Staff account: verified by Firebase Auth only, never stores a password in Firestore
              const storedAdmin = registeredUsers.find(u => u.id === 'usr-admin');
              const { password: _ignored, ...base } = { ...buildUserFromFirebase(cred.user, 'client'), ...(storedAdmin || {}) };
              const adminUser: AppUser = { ...base, id: 'usr-admin', authUid: cred.user.uid, email: credEmail, role: 'admin' };
              await onRegisterUser(adminUser);
              onLoginSuccess(adminUser, false);
              onClose();
              return;
            }
            const existing = await findExistingFirestoreUser(cred.user.uid, credEmail);
            if (existing) {
              const syncedExisting = existing.authUid === cred.user.uid ? existing : { ...existing, authUid: cred.user.uid };
              if (syncedExisting !== existing) {
                await onRegisterUser(syncedExisting);
              }
              onLoginSuccess(syncedExisting, false);
            } else {
              const newUser = buildUserFromFirebase(cred.user, role);
              await onRegisterUser(newUser);
              onLoginSuccess(newUser, false);
            }
            onClose();
            return;
          } catch (err) {
            const code = (err as { code?: string })?.code || '';
            const shouldFallbackToLocalDemo =
              code === 'auth/operation-not-allowed' ||
              code === 'auth/admin-restricted-operation';
            if (!shouldFallbackToLocalDemo) {
              setErrorMsg(translateAuthError(err));
              return;
            }
          }
        }

        // Admin access requires a real Firebase Auth sign-in: no Firestore/default password fallback
        if (role === 'admin' || isAdminEmail(normalizedInputEmail)) {
          setErrorMsg(tr('Email o password non corrette. Riprova.', 'Incorrect email or password. Please try again.'));
          return;
        }

        // 2) Firestore-backed MESA user / catalog chef account verification
        const match = registeredUsers.find(
          u => u.email.trim().toLowerCase() === normalizedInputEmail && u.role === role
        );
        if (match && match.role !== 'admin') {
          const expectedPassword = match.password || 'demo123';
          if (password !== expectedPassword) {
            setErrorMsg(tr('La password inserita non è corretta. Riprova.', 'Incorrect password. Please try again.'));
            return;
          }
          onLoginSuccess(match, false);
          onClose();
          return;
        }

        // Check if registered under another role to give helpful message
        const otherRoleMatch = registeredUsers.find(
          u => u.email.trim().toLowerCase() === normalizedInputEmail
        );
        if (otherRoleMatch) {
          if (otherRoleMatch.role === 'admin') {
            // Never reveal staff accounts or where the staff login lives.
            setErrorMsg(tr('Email o password non corrette. Riprova.', 'Incorrect email or password. Please try again.'));
            return;
          }
          const roleLabel = otherRoleMatch.role === 'chef' ? tr('Cuoco', 'Chef') : tr('Cliente', 'Customer');
          setErrorMsg(
            tr(
              `Questa email è registrata come ${roleLabel}. Seleziona la scheda "${roleLabel}" in alto per accedere.`,
              `This email is registered as a ${roleLabel}. Select the "${roleLabel}" tab above to sign in.`
            )
          );
          return;
        }

        if (role === 'chef') {
          const chefMatch = chefs.find(
            c => (c.email || '').trim().toLowerCase() === normalizedInputEmail
          );
          if (chefMatch) {
            const expectedPassword = chefMatch.password || 'demo123';
            if (password !== expectedPassword) {
              setErrorMsg(tr('La password inserita non è corretta. Riprova.', 'Incorrect password. Please try again.'));
              return;
            }
            const nameParts = chefMatch.name.trim().split(' ');
            const matchedUk = findUkCity(chefMatch.location || '');
            const linkedChefUser: AppUser = {
              id: chefMatch.id.startsWith('chef-') ? chefMatch.id.replace('chef-', '') : `usr-${chefMatch.id}`,
              name: nameParts[0] || chefMatch.name,
              lastName: nameParts.slice(1).join(' ') || 'Chef',
              email: (chefMatch.email || normalizedInputEmail).trim().toLowerCase(),
              phone: chefMatch.phone,
              brandName: chefMatch.name,
              role: 'chef',
              addresses: chefMatch.location
                ? [{
                    id: `addr-${chefMatch.id}`,
                    street: chefMatch.location,
                    city: matchedUk ? `${matchedUk.name}, UK` : 'London, UK',
                    zip: matchedUk?.postcodePrefix || 'SW1A 1AA',
                    isVerified: true
                  }]
                : [],
              createdAt: new Date().toLocaleDateString('en-GB'),
              password: expectedPassword
            };
            await onRegisterUser(linkedChefUser);
            onLoginSuccess(linkedChefUser, false);
            onClose();
            return;
          }
        }
        setErrorMsg(
          tr(
            `Account ${role === 'chef' ? 'Cuoco' : 'Cliente'} non trovato con questa email. Registrati per iniziare!`,
            `No ${role === 'chef' ? 'Chef' : 'Customer'} account found with this email. Sign up to get started!`
          )
        );
      } else {
        // Registration logic
        if (!normalizedInputEmail || !normalizedInputEmail.includes('@')) {
          setErrorMsg(tr('Inserisci un indirizzo email valido.', 'Please enter a valid email address.'));
          return;
        }
        if (password.length < 4) {
          setErrorMsg(tr('La password deve contenere almeno 4 caratteri.', 'Password must be at least 4 characters long.'));
          return;
        }
        if (role === 'chef' && !phone.trim()) {
          setErrorMsg(tr('Inserisci un numero di telefono / WhatsApp per le verifiche cuoco.', 'Please enter a UK phone / WhatsApp number for chef verification.'));
          return;
        }
        if (role === 'chef' && !city.trim() && !isUkLocation(city, zip)) {
          setErrorMsg(
            tr(
              'Seleziona una città attiva nel Regno Unito (UK, es. London, SW1A 1AA).',
              'Please select or enter an active city in the United Kingdom (e.g. London, SW1A 1AA).'
            )
          );
          return;
        }
        if (!privacyAccepted || !liabilityAccepted || (role === 'chef' && !chefIndependentAccepted)) {
          setErrorMsg(
            role === 'chef'
              ? 'To register as a Chef, please accept all mandatory Privacy, MESA intermediary disclaimer, and independent Chef responsibility declarations.'
              : 'To register on MESA UK, please accept the Privacy Notice and MESA Liability Disclaimer.'
          );
          return;
        }

        const existsInUsers = registeredUsers.some(u => u.email.trim().toLowerCase() === normalizedInputEmail);
        const existsInChefs = chefs.some(c => (c.email || '').trim().toLowerCase() === normalizedInputEmail);
        if (existsInUsers || existsInChefs) {
          setErrorMsg(tr('Questa email è già registrata su MESA.', 'This email is already registered on MESA.'));
          return;
        }

        let firebaseUid = '';
        if (isFirebaseConfigured && auth) {
          try {
            const cred = await createUserWithEmailAndPassword(auth, normalizedInputEmail, password);
            firebaseUid = cred.user.uid;
          } catch (err) {
            const code = (err as { code?: string })?.code || '';
            // If Firebase Email/Password provider isn't enabled in Console, proceed with Firestore MESA persistence
            if (code !== 'auth/operation-not-allowed' && code !== 'auth/admin-restricted-operation') {
              setErrorMsg(translateAuthError(err));
              return;
            }
          }
        }

        const generatedId = firebaseUid
          ? `usr-${firebaseUid.slice(0, 6).toUpperCase()}`
          : `usr-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;

        const addresses: UserAddress[] = [];
        const cleanStreet = sanitizeText(street, TEXT_LIMITS.ADDRESS_STREET);
        const cleanCity = sanitizeText(city, TEXT_LIMITS.ADDRESS_CITY);
        const cleanZip = sanitizeText(zip, TEXT_LIMITS.ADDRESS_ZIP).replace(/[^a-zA-Z0-9\s-]/g, '').toUpperCase().trim();
        if (cleanStreet && cleanCity && cleanZip) {
          addresses.push({
            id: `addr-${Math.random().toString(36).substr(2, 4).toUpperCase()}`,
            street: cleanStreet,
            city: cleanCity,
            zip: cleanZip,
            isVerified: false // Admin must verify it
          });
        }

        const cleanPhone = sanitizeText(phone, TEXT_LIMITS.PHONE);
        const cleanBrand = sanitizeText(brandName, TEXT_LIMITS.BRAND_NAME);
        const newUser: AppUser = {
          id: generatedId,
          ...(firebaseUid ? { authUid: firebaseUid } : {}),
          name: sanitizeText(name, TEXT_LIMITS.USER_NAME) || 'User',
          lastName: sanitizeText(lastName, TEXT_LIMITS.USER_NAME) || 'Mesa',
          email: normalizedInputEmail,
          ...(cleanPhone ? { phone: cleanPhone } : {}),
          ...(role === 'chef' && cleanBrand ? { brandName: cleanBrand } : {}),
          ...(avatarUrl.trim() ? { avatarUrl: avatarUrl.trim() } : {}),
          role: role === 'admin' ? 'client' : role,
          addresses: addresses,
          createdAt: new Date().toLocaleDateString('en-GB'),
          legalConsents: {
            privacyAccepted: true,
            termsLiabilityAccepted: true,
            ...(role === 'chef' ? { chefIndependentAccepted: true } : {}),
            acceptedAt: new Date().toISOString(),
            policyVersion: MESA_LEGAL_POLICY_VERSION,
          },
          ...(firebaseUid ? {} : { password }),
        };

        await onRegisterUser(newUser);
        setAvatarUrl('');
        onLoginSuccess(newUser, true);
        onClose();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    if (mode === 'register' && role !== 'admin' && (!privacyAccepted || !liabilityAccepted || (role === 'chef' && !chefIndependentAccepted))) {
      setErrorMsg(
        role === 'chef'
          ? 'Before signing up with Google, please accept the Privacy Notice, MESA intermediary disclaimer, and independent Chef responsibility declaration.'
          : 'Before signing up with Google, please accept the Privacy Notice and MESA Liability Disclaimer.'
      );
      return;
    }
    if (!isFirebaseConfigured || !auth) {
      setErrorMsg(tr('Accesso con Google non disponibile in questa configurazione.', 'Google sign-in is not available in this configuration.'));
      return;
    }
    setIsSubmitting(true);
    try {
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(auth, provider);
      const fbEmail = (cred.user.email || '').trim().toLowerCase();
      let user = await findExistingFirestoreUser(cred.user.uid, fbEmail);
      let isNew = false;
      if (!user) {
        const targetRole = role === 'admin' ? 'client' : role;
        user = {
          ...buildUserFromFirebase(cred.user, targetRole),
          ...(mode === 'register'
            ? {
                legalConsents: {
                  privacyAccepted: true,
                  termsLiabilityAccepted: true,
                  ...(targetRole === 'chef' ? { chefIndependentAccepted: true } : {}),
                  acceptedAt: new Date().toISOString(),
                  policyVersion: MESA_LEGAL_POLICY_VERSION,
                },
              }
            : {}),
        };
        isNew = true;
        await onRegisterUser(user);
      } else if (user.authUid !== cred.user.uid) {
        user = { ...user, authUid: cred.user.uid };
        await onRegisterUser(user);
      }
      onLoginSuccess(user, isNew);
      onClose();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      setErrorMsg(translateAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-2 sm:p-4 overflow-hidden">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      
      <div className="relative z-10 flex flex-col max-h-[90dvh] bg-white rounded-[2rem] sm:rounded-[3rem] shadow-2xl w-full max-w-md sm:max-w-lg overflow-hidden animate-fade-in-up">
        <button 
          type="button"
          onClick={onClose} 
          className={`absolute top-3 right-3 sm:top-3.5 sm:right-3.5 min-w-[40px] min-h-[40px] p-2 rounded-full z-30 transition-all shadow-md active:scale-95 flex items-center justify-center border shrink-0 ${
            role === 'admin'
              ? 'bg-neutral-900/90 hover:bg-neutral-800 text-gray-300 hover:text-white border-white/20'
              : 'bg-white/90 hover:bg-gray-100 text-gray-500 hover:text-gray-900 border-gray-200'
          }`}
          title={tr('Chiudi', 'Close')}
          aria-label={tr('Chiudi', 'Close')}
        >
          <X className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
        </button>

        {/* Role Switcher (Customer / Chef only: Admin login lives on a dedicated route) */}
        {role !== 'admin' && (
        <div className="flex border-b border-gray-100 bg-gray-50 pr-14 sm:pr-16 relative shrink-0">
          <button
            type="button"
            onClick={() => {
              setRole('client');
              setErrorMsg('');
            }}
            className={`flex-1 min-h-[48px] py-3.5 sm:py-4 text-[10px] font-black uppercase tracking-widest flex flex-col items-center justify-center gap-1 transition-colors ${
              role === 'client' ? 'bg-orange-50 text-orange-700 border-b-4 border-orange-600' : 'text-gray-400 hover:bg-gray-100 hover:text-gray-600'
             }`}
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span>{tr('Cliente', 'Customer')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRole('chef');
              setErrorMsg('');
            }}
            className={`flex-1 min-h-[48px] py-3.5 sm:py-4 text-[10px] font-black uppercase tracking-widest flex flex-col items-center justify-center gap-1 transition-colors ${
              role === 'chef' ? 'bg-emerald-50 text-emerald-800 border-b-4 border-emerald-600' : 'text-gray-400 hover:bg-gray-100 hover:text-gray-600'
            }`}
          >
            <ChefHat className="w-4 h-4 shrink-0" />
            <span>{tr('Cuoco', 'Chef')}</span>
          </button>
        </div>
        )}

        <div
          ref={scrollBodyRef}
          className={`flex-1 min-h-0 overflow-y-auto px-5 sm:px-7 pb-6 ${
            role === 'admin' ? 'pt-14 sm:pt-14' : 'pt-6 sm:pt-7'
          }`}
        >
            {/* Banner di Ruolo Ben Visibile per Evitare Errori di Scelta */}
            {role === 'client' && (
              <div className="mb-4 p-3.5 rounded-2xl bg-orange-50 border-2 border-orange-300 flex flex-col gap-1.5 text-left shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
                    <User className="w-4 h-4 shrink-0" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-black uppercase tracking-wider text-orange-950 leading-snug">
                      {mode === 'login' ? tr('ACCESSO AREA CLIENTE', 'CUSTOMER SIGN IN') : tr('REGISTRAZIONE AREA CLIENTE', 'CUSTOMER SIGN UP')}
                    </p>
                    <p className="text-[11px] font-semibold text-orange-800 leading-tight">
                      {mode === 'login' ? tr('Accedi con il tuo account cliente MESA', 'Sign in with your MESA customer account') : tr('Crea un nuovo profilo per ordinare', 'Create a new account to order homemade dishes')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRole('chef');
                    setMode('login');
                    setErrorMsg('');
                  }}
                  className="text-[11px] font-bold text-orange-700 hover:text-emerald-700 underline text-left w-fit pl-10 transition-colors"
                >
                  {tr("Hai cliccato per errore? Passa all'Area Cuoco", 'Wrong area? Switch to Chef Area')}
                </button>
              </div>
            )}

            {role === 'chef' && (
              <div className="mb-4 p-3.5 rounded-2xl bg-emerald-50 border-2 border-emerald-400 flex flex-col gap-1.5 text-left shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <ChefHat className="w-4 h-4 shrink-0" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-black uppercase tracking-wider text-emerald-950 leading-snug">
                      {mode === 'login' ? tr('ACCESSO AREA CUOCO', 'CHEF SIGN IN') : tr('REGISTRAZIONE AREA CUOCO', 'CHEF SIGN UP')}
                    </p>
                    <p className="text-[11px] font-semibold text-emerald-800 leading-tight">
                      {mode === 'login' ? tr('Accedi alla tua cucina con email e password', 'Sign in to your kitchen with email and password') : tr('Apri la tua cucina su MESA come chef', 'Open your independent kitchen on MESA')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRole('client');
                    setMode('login');
                    setErrorMsg('');
                  }}
                  className="text-[11px] font-bold text-emerald-800 hover:text-orange-600 underline text-left w-fit pl-10 transition-colors"
                >
                  {tr("Hai cliccato per errore? Passa all'Area Cliente", 'Wrong area? Switch to Customer Area')}
                </button>
              </div>
            )}

            {role === 'admin' && (
              <div className="mb-4 p-4 rounded-2xl bg-gradient-to-r from-slate-900 to-violet-950 border-2 border-violet-500/50 text-white flex flex-col gap-2 text-left shadow-lg shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-violet-600 text-white flex items-center justify-center shrink-0">
                      <Lock className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-black uppercase tracking-wider text-violet-200 leading-snug">
                        {tr('ACCESSO RISERVATO ADMIN', 'RESTRICTED ADMIN ACCESS')}
                      </p>
                      <p className="text-[10px] font-medium text-gray-300">
                        {tr('Solo login staff autorizzato • Nessuna registrazione pubblica', 'Authorised staff login only • No public registration')}
                      </p>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (initialRole === 'admin') {
                      onClose();
                    } else {
                      setRole('client');
                      setMode('login');
                      setEmail('');
                      setPassword('');
                      setErrorMsg('');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold text-violet-300 hover:text-white underline w-fit pl-10 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{tr('Torna indietro', 'Go back')}</span>
                </button>
              </div>
            )}

            {/* Schede Accedi / Nuovo su MESA? Registrati ben visibili subito sotto al banner */}
            {role !== 'admin' && (
              <div className="mb-4 p-1 rounded-2xl bg-gray-100 grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => { setMode('login'); setErrorMsg(''); }}
                  className={`min-h-[44px] py-2.5 px-3 rounded-xl text-xs font-black uppercase tracking-wide transition-all ${
                    mode === 'login'
                      ? role === 'chef'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-orange-600 text-white shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {tr('Accedi', 'Sign In')}
                </button>
                <button
                  type="button"
                  onClick={() => { setMode('register'); setErrorMsg(''); }}
                  className={`min-h-[44px] py-2.5 px-3 rounded-xl text-xs font-black tracking-tight transition-all ${
                    mode === 'register'
                      ? role === 'chef'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-orange-600 text-white shadow-sm'
                      : role === 'chef'
                        ? 'text-emerald-800 hover:bg-emerald-50'
                        : 'text-orange-700 hover:bg-orange-50'
                  }`}
                >
                  {tr('Nuovo su MESA? Registrati', 'New to MESA? Sign Up')}
                </button>
              </div>
            )}

            <h2 className="text-2xl sm:text-3xl font-black text-gray-900 italic tracking-tight mb-1.5">
              {role === 'admin'
                ? tr('Pannello di Controllo', 'Control Panel')
                : mode === 'login'
                  ? tr('Bentornato!', 'Welcome back!')
                  : role === 'client'
                    ? tr('Unisciti a MESA', 'Join MESA')
                    : tr('Registrati come Cuoco', 'Register as a Chef')}
            </h2>
            <p className="text-gray-500 text-sm font-medium mb-4 leading-relaxed">
              {role === 'admin' 
                ? tr('Accedi alla visione a 360° per approvare e convalidare utenti, candidature cuochi e indirizzi.', 'Sign in to manage users, chef applications, orders and settings.')
                : mode === 'login' 
                  ? (role === 'chef'
                      ? tr('Accedi per gestire i tuoi piatti e gli ordini della tua cucina.', 'Sign in to manage your dishes and incoming kitchen orders.')
                      : tr('Accedi per ordinare dalla vetrina, gestire i tuoi indirizzi e i tuoi ordini.', 'Sign in to order from local kitchens, manage your addresses and track your orders.'))
                  : role === 'client' 
                    ? tr("Registrati per ordinare piatti fatti in casa dalle cucine verificate. Il tuo profilo sarà subito visibile nell'Area Admin.", 'Create a free account to order homemade dishes from independent local chefs.') 
                    : tr("Crea il tuo account Cuoco: verrai sincronizzato con l'Area Admin per la verifica e l'attivazione nel catalogo MESA.", 'Create your independent Chef account to be reviewed and listed on MESA.')}
            </p>

            <form id="mesa-auth-form" onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'register' && role !== 'admin' && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <input 
                        type="text" 
                        placeholder={tr('Nome', 'First Name')} 
                        maxLength={TEXT_LIMITS.USER_NAME}
                        value={name} 
                        onChange={e => setName(sanitizeInputLive(e.target.value, TEXT_LIMITS.USER_NAME))} 
                        className="w-full p-4 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all bg-gray-50 text-sm font-bold placeholder-gray-400" 
                        required 
                      />
                    </div>
                    <div>
                      <input 
                        type="text" 
                        placeholder={tr('Cognome', 'Last Name')} 
                        maxLength={TEXT_LIMITS.USER_NAME}
                        value={lastName} 
                        onChange={e => setLastName(sanitizeInputLive(e.target.value, TEXT_LIMITS.USER_NAME))} 
                        className="w-full p-4 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all bg-gray-50 text-sm font-bold placeholder-gray-400" 
                        required 
                      />
                    </div>
                  </div>

                  {role === 'chef' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <input 
                        type="text" 
                        placeholder={tr('Nome Cucina / Brand', 'Kitchen / Brand Name')} 
                        maxLength={TEXT_LIMITS.BRAND_NAME}
                        value={brandName} 
                        onChange={e => setBrandName(sanitizeInputLive(e.target.value, TEXT_LIMITS.BRAND_NAME))} 
                        className="w-full p-4 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all bg-gray-50 text-sm font-bold placeholder-gray-400" 
                      />
                      <div className="relative">
                        <Smartphone className="w-4 h-4 text-orange-600 absolute left-4 top-1/2 -translate-y-1/2" />
                        <input 
                          type="tel" 
                          placeholder={tr('Telefono / WhatsApp *', 'UK Phone / WhatsApp *')} 
                          maxLength={TEXT_LIMITS.PHONE}
                          value={phone} 
                          onChange={e => setPhone(sanitizeInputLive(e.target.value, TEXT_LIMITS.PHONE))} 
                          className="w-full pl-11 pr-4 py-4 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all bg-gray-50 text-sm font-bold placeholder-gray-400" 
                          required 
                        />
                      </div>
                    </div>
                  )}

                  <ImagePickerBox
                    variant="avatar"
                    compact
                    value={avatarUrl}
                    onChange={setAvatarUrl}
                    label={role === 'chef' ? tr('Foto Profilo Cuoco (consigliata)', 'Chef Profile Photo (recommended)') : tr('Foto Profilo (opzionale)', 'Profile Photo (optional)')}
                    helperText={
                      role === 'chef'
                        ? tr('Carica una tua foto dal dispositivo o incolla un link per il tuo profilo cuoco.', 'Upload a photo from your device or paste a link for your chef profile.')
                        : tr('Personalizza il tuo account caricando una foto profilo.', 'Personalise your account by uploading a profile photo.')
                    }
                  />
                </>
              )}
              <input 
                type="email" 
                autoComplete="email"
                placeholder={role === 'chef' && mode === 'login' ? tr('Email privata del Cuoco', 'Chef Email Address') : tr('Indirizzo Email', 'Email Address')} 
                value={email} 
                onChange={e => setEmail(e.target.value)} 
                className="w-full p-4 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all bg-gray-50 text-sm font-bold placeholder-gray-400" 
                required 
              />
              
              <div className="relative">
                <input 
                  type={showPassword ? "text" : "password"} 
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder="Password" 
                  value={password} 
                  onChange={e => setPassword(e.target.value)} 
                  className="w-full p-4 pr-12 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all bg-gray-50 text-sm font-bold placeholder-gray-400" 
                  required 
                />
                <button 
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>

              {/* Address fields during registration */}
              {mode === 'register' && role !== 'admin' && (
                <div className="space-y-3 bg-gray-50/50 p-6 rounded-[2rem] border border-gray-100 mt-4 pt-5">
                  <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-orange-600" />
                      <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                        {role === 'chef' ? tr('Sede della tua Cucina (UK)', 'Your Kitchen Location (UK)') : tr('Il tuo Indirizzo (UK)', 'Your Delivery Address (UK)')}
                      </span>
                    </div>
                    {role === 'chef' && (
                      <span className="text-[9px] font-black uppercase tracking-wider bg-orange-100 text-orange-800 px-2.5 py-0.5 rounded-full border border-orange-200">
                        🇬🇧 United Kingdom (UK)
                      </span>
                    )}
                  </div>

                  {role === 'chef' && (
                    <div>
                      <label className="block text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1">
                        {tr('Città nel Regno Unito *', 'UK City *')}
                      </label>
                      <select
                        value={findUkCity(city)?.name || ''}
                        onChange={(e) => {
                          const chosen = UK_CITIES.find(c => c.name === e.target.value);
                          if (chosen) {
                            setCity(`${chosen.name}, UK`);
                            setZip(chosen.postcodePrefix);
                            setErrorMsg('');
                          }
                        }}
                        className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none bg-white text-xs font-bold text-gray-900"
                      >
                        <option value="">-- Select a UK city --</option>
                        {UK_CITIES.map(c => (
                          <option key={c.name} value={c.name}>
                            {c.name}, UK • {c.postcodePrefix} ({c.region})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  
                  <input 
                    type="text" 
                    placeholder={tr('Via e Numero Civico', 'Street Address & House Number')} 
                    maxLength={TEXT_LIMITS.ADDRESS_STREET}
                    value={street}
                    onChange={e => setStreet(sanitizeInputLive(e.target.value, TEXT_LIMITS.ADDRESS_STREET))}
                    className="w-full p-3 border border-gray-100 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all bg-white text-xs font-bold"
                    required
                  />

                  <div className="grid grid-cols-2 gap-3">
                    <input 
                      type="text" 
                      placeholder={role === 'chef' ? 'City (e.g. London)' : 'City (e.g. London)'} 
                      maxLength={TEXT_LIMITS.ADDRESS_CITY}
                      value={city}
                      onChange={e => setCity(sanitizeInputLive(e.target.value, TEXT_LIMITS.ADDRESS_CITY))}
                      className="w-full p-3 border border-gray-100 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all bg-white text-xs font-bold"
                      required
                    />
                    <input 
                      type="text" 
                      placeholder="Postcode (e.g. SW1A 1AA)" 
                      value={zip}
                      onChange={e => setZip(e.target.value.replace(/[^a-zA-Z0-9\s-]/g, '').toUpperCase().slice(0, 10))}
                      className="w-full p-3 border border-gray-100 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all bg-white text-xs font-bold"
                      maxLength={10}
                      required
                    />
                  </div>
                  <p className="text-[9px] text-gray-400 font-bold italic leading-tight mt-1">
                    {role === 'chef'
                      ? tr('La registrazione sarà subito visibile nell\'Area Admin per la convalida.', 'Your kitchen profile will appear in the MESA UK Admin Area for review and activation.')
                      : tr('L\'indirizzo inserito verrà salvato sul tuo profilo per consegne e ritiri.', 'Your address will be saved to your profile for local delivery and pickup orders.')}
                  </p>
                </div>
              )}

              {/* Mandatory Privacy & Liability Consent Box */}
              {mode === 'register' && role !== 'admin' && (
                <div className="space-y-2.5 bg-orange-50/70 border border-orange-200 rounded-2xl p-4 text-left">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[10px] font-black uppercase tracking-widest text-orange-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                      Privacy &amp; Liability (Mandatory)
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsLegalModalOpen(true)}
                      className="text-[10px] font-black text-orange-700 hover:text-black underline"
                    >
                      Read full notice / PDF
                    </button>
                  </div>

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={privacyAccepted}
                      onChange={(e) => {
                        setPrivacyAccepted(e.target.checked);
                        if (errorMsg) setErrorMsg('');
                      }}
                      className="w-4 h-4 mt-0.5 accent-orange-600 rounded shrink-0"
                    />
                    <span className="text-[11px] font-semibold text-gray-800 leading-snug">
                      I have read and accept the <strong>Privacy Notice (UK GDPR)</strong> for processing my personal data required to run my MESA UK account. *
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={liabilityAccepted}
                      onChange={(e) => {
                        setLiabilityAccepted(e.target.checked);
                        if (errorMsg) setErrorMsg('');
                      }}
                      className="w-4 h-4 mt-0.5 accent-orange-600 rounded shrink-0"
                    />
                    <span className="text-[11px] font-semibold text-gray-800 leading-snug">
                      I understand that <strong>MESA UK acts strictly as a technology intermediary</strong>: MESA does not prepare, sell, inspect, or warrant food and accepts no liability for the direct relationship between Chef and Customer (including allergens, food safety, and collection/delivery). *
                    </span>
                  </label>

                  {role === 'chef' && (
                    <label className="flex items-start gap-2.5 cursor-pointer pt-1 border-t border-orange-200/70">
                      <input
                        type="checkbox"
                        checked={chefIndependentAccepted}
                        onChange={(e) => {
                          setChefIndependentAccepted(e.target.checked);
                          if (errorMsg) setErrorMsg('');
                        }}
                        className="w-4 h-4 mt-0.5 accent-emerald-600 rounded shrink-0"
                      />
                      <span className="text-[11px] font-semibold text-emerald-950 leading-snug">
                        As an <strong>independent Chef</strong>, I accept sole responsibility for UK food hygiene (FSA / Local Council registration), UK 14 Allergens disclosures, and HMRC tax compliance, and agree to indemnify MESA from any claim arising from my dishes. *
                      </span>
                    </label>
                  )}
                </div>
              )}

              {errorMsg && (
                <div className={`p-4 rounded-xl text-xs font-bold border ${errorMsg.includes('Compilato') ? 'bg-orange-50 border-orange-200 text-orange-850' : 'bg-red-50 border-red-200 text-red-500'}`}>
                  {errorMsg}
                </div>
              )}
              
            </form>

            {role === 'chef' && mode === 'register' && onOpenOnboarding && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenOnboarding();
                }}
                className="mt-3 w-full min-h-[44px] py-3 px-4 bg-orange-50 hover:bg-orange-100 border border-orange-200 text-orange-800 rounded-2xl text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all"
              >
                <Sparkles className="w-4 h-4 text-orange-600 shrink-0" />
                <span>{tr('Oppure compila Candidatura Completa (HACCP & Menu)', 'Or fill in Full Chef Application (Food Hygiene & Menu)')}</span>
              </button>
            )}

            {role !== 'admin' && (
              <div className="mt-5">
                <div className="flex items-center gap-3 mb-3.5">
                  <div className="h-px flex-1 bg-gray-200" />
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{tr('oppure', 'or')}</span>
                  <div className="h-px flex-1 bg-gray-200" />
                </div>
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={isSubmitting}
                  className="w-full min-h-[44px] py-3 font-black uppercase tracking-widest rounded-2xl border-2 border-gray-200 text-gray-700 hover:border-orange-500 hover:text-orange-600 transition-all active:scale-95 text-xs flex items-center justify-center gap-2 bg-white disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/>
                    <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/>
                    <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"/>
                    <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571.001-.001.002-.001.003-.002l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/>
                  </svg>
                  {tr('Accedi con Google', 'Continue with Google')}
                </button>
              </div>
            )}
          </div>

          <div className="shrink-0 sticky bottom-0 z-20 bg-white border-t border-gray-100 px-5 sm:px-7 pt-3.5 pb-sticky-safe shadow-[0_-6px_20px_-8px_rgba(0,0,0,0.12)] flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-black uppercase tracking-wider text-xs rounded-2xl transition-colors shrink-0"
            >
              {tr('Chiudi', 'Close')}
            </button>
            <button 
              type="submit"
              form="mesa-auth-form"
              disabled={isSubmitting}
              className={`flex-1 min-h-[48px] py-3 px-4 font-black uppercase tracking-widest rounded-2xl shadow-xl transition-all active:scale-95 text-xs ${
                role === 'admin'
                  ? 'bg-gradient-to-r from-slate-900 to-violet-900 hover:from-violet-950 hover:to-slate-900 text-white border border-violet-400/30'
                  : role === 'chef'
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-orange-600 hover:bg-orange-700 text-white'
              } disabled:opacity-60 disabled:cursor-not-allowed`}
            >
              {isSubmitting
                ? tr('Salvataggio in corso...', 'Saving...')
                : role === 'admin'
                  ? tr('Entra nella Dashboard', 'Open Dashboard')
                  : mode === 'login'
                    ? tr('Accedi', 'Sign In')
                    : role === 'chef'
                      ? tr('Registrati & Invia', 'Sign Up & Submit')
                      : tr('Registrati', 'Sign Up')}
            </button>
          </div>
      </div>

      <LegalConsentModal
        isOpen={isLegalModalOpen}
        onClose={() => setIsLegalModalOpen(false)}
        role={role === 'chef' ? 'chef' : 'client'}
      />
    </div>
  );
};
