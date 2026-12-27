import React, { useState, useEffect } from 'react';
import { 
  X, ChefHat, ShieldCheck, Camera, FileText, Check, ArrowRight, 
  Sparkles, MapPin, Smartphone, Loader2, Upload, Trash2, Eye, 
  FileCheck, AlertCircle, Building2, User, Mail, Globe, Lock,
  Calendar, Clock, Sun, Moon, Sunset, CalendarDays, Plus, CheckSquare
} from 'lucide-react';
import { Chef, AppUser, ChefApplication, ChefDocument, Continent } from '../types';
import { CountryFlag } from './CountryFlag';
import { ImagePickerBox } from './ImagePickerBox';
import { AllergensPicker } from './Allergens';
import { UK_CITIES, findUkCity } from './italianTerritoryData';
import { sanitizeInputLive, sanitizeText, TEXT_LIMITS } from '../utils/sanitize';

interface ChefOnboardingProps {
  isOpen: boolean;
  onClose: () => void;
  onChefCreate?: (chef: Chef) => void;
  onSubmitApplication?: (application: ChefApplication, chosenPassword?: string) => Promise<void> | void;
  currentUser?: AppUser | null;
}

const WEEKDAYS = [
  { id: 1, label: 'Monday', short: 'Mon', flag: 'M' },
  { id: 2, label: 'Tuesday', short: 'Tue', flag: 'T' },
  { id: 3, label: 'Wednesday', short: 'Wed', flag: 'W' },
  { id: 4, label: 'Thursday', short: 'Thu', flag: 'T' },
  { id: 5, label: 'Friday', short: 'Fri', flag: 'F' },
  { id: 6, label: 'Saturday', short: 'Sat', flag: 'S' },
  { id: 0, label: 'Sunday', short: 'Sun', flag: 'S' },
];

const PRESET_TIME_SLOTS = [
  { id: 'lunch', label: 'Hot Lunch', slot: '12:00 - 15:00', icon: Sun, desc: 'Lunchtime takeaway or express local delivery' },
  { id: 'afternoon', label: 'Afternoon & Treats', slot: '15:00 - 18:00', icon: Sunset, desc: 'Traditional snacks and homemade bakes' },
  { id: 'dinner', label: 'Family Dinner', slot: '19:00 - 22:00', icon: Moon, desc: 'Peak slot for evening dinners' },
  { id: 'late_dinner', label: 'Late Evening', slot: '21:00 - 23:30', icon: Clock, desc: 'For late-night orders' },
];

const compressImageFile = (file: File, maxWidth = 640, quality = 0.72): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Errore nella lettura dell\'immagine.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!file.type.startsWith('image/') || !result) {
        resolve(result);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(result.length <= 180000 ? result : '');
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result.length <= 180000 ? result : '');
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });

export const ChefOnboarding: React.FC<ChefOnboardingProps> = ({ 
  isOpen, 
  onClose, 
  onSubmitApplication,
  currentUser 
}) => {
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [submittedAppId, setSubmittedAppId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Form State
  const [fullName, setFullName] = useState(currentUser ? `${currentUser.name} ${currentUser.lastName}`.trim() : '');
  const [brandName, setBrandName] = useState(currentUser ? (currentUser.brandName || `${currentUser.name} Home Chef`) : '');
  const [email, setEmail] = useState(currentUser ? currentUser.email : '');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState(currentUser?.phone || '+44 ');
  const [nationality, setNationality] = useState('🇬🇧');
  const [countryName, setCountryName] = useState('United Kingdom');
  const [continent, setContinent] = useState<Continent>('Europa');
  const [location, setLocation] = useState(
    currentUser?.addresses?.[0]
      ? `${currentUser.addresses[0].street}, ${currentUser.addresses[0].city}`
      : 'London, UK'
  );
  const [bio, setBio] = useState('');
  const [specialties, setSpecialties] = useState<string[]>(['Homemade Cooking', 'Family Recipes']);
  const [newSpecialty, setNewSpecialty] = useState('');

  // Availability & Calendar Schedule State
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 2, 3, 4, 5, 6]); // Lun-Sab default
  const [selectedSlots, setSelectedSlots] = useState<string[]>(['12:00 - 15:00', '19:00 - 22:00']);
  const [customSlotStart, setCustomSlotStart] = useState('11:30');
  const [customSlotEnd, setCustomSlotEnd] = useState('14:30');

  // Media & Documents (vuoti di default per raccogliere solo foto reali del cuoco)
  const [avatarUrl, setAvatarUrl] = useState('');
  const [kitchenPhotos, setKitchenPhotos] = useState<string[]>([]);

  // Documents (empty by default so applicants must upload real files)
  const [documents, setDocuments] = useState<ChefDocument[]>([]);
  const [vatNumber, setVatNumber] = useState('');
  const [sciaIadProtocol, setSciaIadProtocol] = useState('');
  const [foodSafetyAccepted, setFoodSafetyAccepted] = useState(true);

  // Proposed Dish (vuoti di default così il cuoco inserisce il suo vero piatto forte)
  const [proposedDishName, setProposedDishName] = useState('');
  const [proposedDishDesc, setProposedDishDesc] = useState('');
  const [proposedDishPrice, setProposedDishPrice] = useState<number>(0);
  const [proposedDishImage, setProposedDishImage] = useState<string>('');
  const [proposedDishAllergens, setProposedDishAllergens] = useState<string[]>([]);

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setIsSuccess(false);
      setIsSubmitting(false);
      setErrorMsg('');
      if (currentUser) {
        setFullName(`${currentUser.name} ${currentUser.lastName}`.trim());
        setBrandName(currentUser.brandName || `${currentUser.name} Home Chef`);
        setEmail(currentUser.email);
        if (currentUser.phone) setPhone(currentUser.phone);
        if (currentUser.avatarUrl) setAvatarUrl(currentUser.avatarUrl);
        if (currentUser.addresses?.[0]) {
          setLocation(`${currentUser.addresses[0].street}, ${currentUser.addresses[0].city}`);
        }
      }
    }
  }, [isOpen, currentUser?.id]);

  if (!isOpen) return null;

  // Day toggle
  const toggleDay = (dayId: number) => {
    setSelectedDays(prev => 
      prev.includes(dayId) ? prev.filter(d => d !== dayId) : [...prev, dayId].sort((a,b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b))
    );
  };

  const setPresetDays = (mode: 'all' | 'weekdays' | 'weekend') => {
    if (mode === 'all') setSelectedDays([1, 2, 3, 4, 5, 6, 0]);
    if (mode === 'weekdays') setSelectedDays([1, 2, 3, 4, 5]);
    if (mode === 'weekend') setSelectedDays([6, 0]);
  };

  // Time slot toggle
  const toggleSlot = (slotStr: string) => {
    setSelectedSlots(prev => 
      prev.includes(slotStr) ? prev.filter(s => s !== slotStr) : [...prev, slotStr]
    );
  };

  const handleAddCustomSlot = () => {
    if (customSlotStart && customSlotEnd) {
      const formatted = `${customSlotStart} - ${customSlotEnd}`;
      if (!selectedSlots.includes(formatted)) {
        setSelectedSlots(prev => [...prev, formatted]);
      }
    }
  };

  const handleRemoveSlot = (slotStr: string) => {
    setSelectedSlots(prev => prev.filter(s => s !== slotStr));
  };

  // File upload handlers (compressed to keep Firestore documents lightweight & well under 1MB)

  const handleKitchenPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 640, 0.7);
      if (compressed) {
        setKitchenPhotos(prev => [...prev.slice(0, 2), compressed]);
        setErrorMsg('');
      }
    } catch {
      setErrorMsg('Unable to read this kitchen photo.');
    }
  };

  const MAX_PDF_DOC_BYTES = 450 * 1024;
  const MAX_TOTAL_DOCS_DATA_CHARS = 700 * 1024;

  const handleDocumentFileUpload = (type: 'id_card' | 'haccp_certificate' | 'scia_iad' | 'kitchen_hygiene' | 'other', title: string) => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    let fileData: string | undefined;
    if (file.type.startsWith('image/')) {
      try {
        fileData = await compressImageFile(file, 640, 0.65);
      } catch {
        setErrorMsg('Unable to read this image. Please try a JPG or PNG file.');
        return;
      }
    } else if (file.size <= MAX_PDF_DOC_BYTES) {
      fileData = await new Promise<string | undefined>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
        reader.onerror = () => resolve(undefined);
        reader.readAsDataURL(file);
      });
      if (!fileData) {
        setErrorMsg('Unable to read this PDF document. Please retry or upload a photo of the document.');
        return;
      }
    } else {
      setErrorMsg(`The file "${file.name}" exceeds 450 KB. Please upload a smaller PDF or take a JPG/PNG photo (MESA compresses it automatically).`);
      return;
    }

    const otherDocsSize = documents
      .filter(d => d.type !== type)
      .reduce((acc, d) => acc + (d.fileData?.length || 0), 0);
    if (otherDocsSize + (fileData?.length || 0) > MAX_TOTAL_DOCS_DATA_CHARS) {
      setErrorMsg('Total attached document size is too large. Please upload a JPG/PNG photo of the document so MESA can compress it automatically.');
      return;
    }

    const newDoc: ChefDocument = {
      id: `doc-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      type,
      title,
      fileName: file.name,
      fileSize: file.size >= 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
        : `${Math.max(1, Math.round(file.size / 1024))} KB`,
      ...(fileData ? { fileData } : {}),
      uploadedAt: new Date().toLocaleDateString('en-GB'),
      isVerified: false
    };
    setDocuments(prev => [...prev.filter(d => d.type !== type), newDoc]);
    setErrorMsg('');
  };

  const handleRemoveDoc = (id: string) => {
    setDocuments(prev => prev.filter(d => d.id !== id));
  };

  const handleAddSpecialty = () => {
    if (newSpecialty.trim() && !specialties.includes(newSpecialty.trim())) {
      setSpecialties(prev => [...prev, newSpecialty.trim()]);
      setNewSpecialty('');
    }
  };

  const handleRemoveSpecialty = (spec: string) => {
    setSpecialties(prev => prev.filter(s => s !== spec));
  };

  const handleNextStep = () => {
    setErrorMsg('');
    if (step === 1) {
      if (!fullName.trim() || !brandName.trim() || !email.trim() || !email.includes('@') || !phone.trim() || phone.trim() === '+44' || !location.trim()) {
        setErrorMsg('Please fill in all required (*) Profile, Email, Phone, and Kitchen Location fields before continuing.');
        return;
      }
      if (!currentUser && password.trim().length > 0 && password.trim().length < 4) {
        setErrorMsg('Password (if provided) must be at least 4 characters long.');
        return;
      }
    }
    setStep(prev => Math.min(5, prev + 1));
  };

  const handleSubmit = async () => {
    setErrorMsg('');
    if (!fullName.trim() || !brandName.trim() || !email.trim() || !phone.trim() || !location.trim()) {
      setErrorMsg('Please complete all required profile fields in Step 1.');
      setStep(1);
      return;
    }
    if (!proposedDishName.trim() || !proposedDishDesc.trim() || !proposedDishPrice || proposedDishPrice <= 0) {
      setErrorMsg('Please enter the name, description, and a valid price (£) for your first dish.');
      return;
    }
    if (!foodSafetyAccepted) {
      setErrorMsg('Please confirm the food hygiene compliance and independent chef liability declaration in Step 3.');
      setStep(3);
      return;
    }

    setIsSubmitting(true);
    const appId = `APP-CHEF-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;

    const newApplication: ChefApplication = {
      id: appId,
      ...(currentUser?.id ? { userId: currentUser.id } : {}),
      ...(currentUser?.authUid ? { authUid: currentUser.authUid } : {}),
      fullName: sanitizeText(fullName, TEXT_LIMITS.USER_NAME),
      brandName: sanitizeText(brandName, TEXT_LIMITS.BRAND_NAME),
      email: email.trim().toLowerCase(),
      phone: sanitizeText(phone, TEXT_LIMITS.PHONE),
      nationality: sanitizeText(nationality, 16) || '🇬🇧',
      countryName: sanitizeText(countryName, TEXT_LIMITS.ADDRESS_CITY) || 'United Kingdom',
      continent: continent || 'Europa',
      location: sanitizeText(location, TEXT_LIMITS.ADDRESS_STREET),
      bio: sanitizeText(bio, TEXT_LIMITS.CHEF_BIO) || 'Passionate about authentic homemade cooking.',
      specialties: specialties.length > 0 ? specialties.map(s => sanitizeText(s, 40)).filter(Boolean) : ['Homemade Cooking'],
      avatarUrl: avatarUrl || 'https://images.unsplash.com/photo-1577219491135-ce391730fb2c?auto=format&fit=crop&w=400&q=80',
      kitchenPhotos: kitchenPhotos,
      documents: documents,
      ...(vatNumber.trim() ? { vatNumber: sanitizeText(vatNumber, 32) } : {}),
      ...(sciaIadProtocol.trim() ? { sciaIadProtocol: sanitizeText(sciaIadProtocol, 80) } : {}),
      foodSafetyAccepted,
      proposedDishName: sanitizeText(proposedDishName, TEXT_LIMITS.DISH_NAME),
      proposedDishDesc: sanitizeText(proposedDishDesc, TEXT_LIMITS.DISH_DESC) || 'Freshly prepared to order.',
      proposedDishPrice: proposedDishPrice || 14.50,
      ...(proposedDishImage.trim() ? { proposedDishImage: proposedDishImage.trim() } : {}),
      proposedDishAllergens,
      availableDays: selectedDays.length > 0 ? selectedDays : [1, 2, 3, 4, 5, 6],
      availabilitySlots: selectedSlots.length > 0 ? selectedSlots : ['12:00 - 15:00', '19:00 - 22:00'],
      status: 'pending',
      submittedAt: new Date().toLocaleString('en-GB')
    };

    try {
      if (onSubmitApplication) {
        await onSubmitApplication(newApplication, password.trim() || undefined);
      }
      setSubmittedAppId(appId);
      setIsSuccess(true);
    } catch {
      setErrorMsg('Error saving your application. Please check your connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-6 overflow-hidden">
      <div className="fixed inset-0 bg-black/90 backdrop-blur-xl animate-fade-in" onClick={onClose} />
      
      <div className="relative bg-white w-full max-w-3xl max-h-[90dvh] rounded-[2rem] sm:rounded-[3rem] shadow-2xl overflow-hidden border border-gray-100 z-10 flex flex-col">
        
        {/* Header Branding */}
        <div className="shrink-0 bg-black p-5 sm:p-7 text-white flex items-center justify-between border-b-8 border-emerald-600">
           <div className="flex items-center gap-3 sm:gap-5 min-w-0">
              <div className="w-11 h-11 sm:w-14 sm:h-14 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-2xl flex items-center justify-center shadow-xl shrink-0">
                 <ChefHat className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
              </div>
              <div className="min-w-0">
                 <div className="flex items-center gap-2 mb-1">
                   <span className="text-[9px] font-black bg-emerald-500 text-black px-2 py-0.5 rounded-full uppercase tracking-widest">
                     MESA Partner Program
                   </span>
                 </div>
                 <h2 className="text-xl sm:text-3xl font-black italic tracking-tighter leading-none text-white truncate">
                   Chef Application &amp; Verification
                 </h2>
              </div>
           </div>
           <button
             type="button"
             onClick={onClose}
             aria-label="Close"
             className="min-w-[44px] min-h-[44px] p-2.5 hover:bg-white/10 rounded-full transition-colors text-gray-300 flex items-center justify-center shrink-0"
           >
             <X className="w-6 h-6" />
           </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-8">
          {isSuccess ? (
            <div className="text-center py-10 sm:py-16 animate-fade-in space-y-6">
               <div className="w-20 h-20 sm:w-24 sm:h-24 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
                  <Check className="w-10 h-10 sm:w-12 sm:h-12 stroke-[3]" />
               </div>
               
               <div>
                 <span className="text-[10px] font-black uppercase tracking-widest bg-gray-100 text-gray-700 px-3 py-1 rounded-full">
                   Application ID: {submittedAppId}
                 </span>
                 <h3 className="text-3xl sm:text-4xl font-black italic text-gray-900 mt-3 mb-2">
                   Application Submitted!
                 </h3>
                 <p className="text-gray-600 font-medium max-w-lg mx-auto text-sm sm:text-base leading-relaxed">
                   Your details and self-declared documents (Food Hygiene &amp; Photo ID) have been forwarded to the <strong>MESA UK Admin</strong>. We will review your profile within 24 working hours to activate your independent chef listing (MESA does not perform physical kitchen inspections or issue sanitary certifications).
                 </p>
               </div>

               <div className="p-6 bg-orange-50 border border-orange-200 rounded-3xl text-left max-w-md mx-auto space-y-3">
                 <div className="flex items-center gap-2 text-orange-800 font-black text-xs uppercase tracking-wider">
                   <ShieldCheck className="w-4 h-4 text-orange-600" />
                   Status: Under Review
                 </div>
                 <p className="text-xs text-orange-950 font-medium leading-relaxed">
                   You will see your updated status directly in your Chef Area as soon as the Admin reviews your application and publishes your profile in the MESA UK directory.
                 </p>
               </div>
            </div>
          ) : (
            <>
              {/* Step Progress Bar */}
              <div className="mb-8">
                <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-gray-400 mb-2 overflow-x-auto scrollbar-hide gap-2">
                  <span className={step >= 1 ? 'text-emerald-600 font-extrabold whitespace-nowrap' : 'whitespace-nowrap'}>1. Profile</span>
                  <span className={step >= 2 ? 'text-emerald-600 font-extrabold whitespace-nowrap' : 'whitespace-nowrap'}>2. Photos</span>
                  <span className={step >= 3 ? 'text-emerald-600 font-extrabold whitespace-nowrap' : 'whitespace-nowrap'}>3. Hygiene</span>
                  <span className={step >= 4 ? 'text-emerald-600 font-extrabold whitespace-nowrap' : 'whitespace-nowrap'}>4. Schedule</span>
                  <span className={step >= 5 ? 'text-emerald-600 font-extrabold whitespace-nowrap' : 'whitespace-nowrap'}>5. First Dish</span>
                </div>
                <div className="flex gap-1.5">
                   {[1, 2, 3, 4, 5].map(i => (
                     <div key={i} className={`h-2 flex-1 rounded-full transition-all duration-300 ${step >= i ? 'bg-emerald-600' : 'bg-gray-100'}`} />
                   ))}
                </div>
              </div>

              {/* STEP 1: Profile & Contact */}
              {step === 1 && (
                <div className="animate-fade-in text-left space-y-6">
                   <div className="border-b border-gray-100 pb-4">
                     <h3 className="text-xl sm:text-2xl font-black italic tracking-tight text-gray-900 flex items-center gap-2.5">
                        <User className="w-6 h-6 text-orange-600" /> Personal Details &amp; Contact
                     </h3>
                     <p className="text-xs text-gray-500 font-medium mt-1">Enter your personal details to apply as an independent chef on MESA UK.</p>
                   </div>

                   <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Full Name *</label>
                          <input 
                            type="text" 
                            value={fullName} 
                            onChange={(e) => setFullName(e.target.value)} 
                            placeholder="e.g. Sarah Jenkins" 
                            className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-orange-500 font-bold text-sm" 
                            required 
                          />
                        </div>

                        <div>
                          <label className="block text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Kitchen / Brand Name *</label>
                          <input 
                            type="text" 
                            value={brandName} 
                            onChange={(e) => setBrandName(e.target.value)} 
                            placeholder="e.g. Chef Sarah - Authentic Kitchen" 
                            className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-orange-500 font-bold text-sm" 
                            required 
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Contact / Login Email *</label>
                          <input 
                            type="email" 
                            value={email} 
                            onChange={(e) => setEmail(e.target.value)} 
                            placeholder="e.g. chef.sarah@gmail.com" 
                            className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-orange-500 font-bold text-sm" 
                            required 
                          />
                        </div>

                        <div>
                          <label className="block text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1.5">UK Phone / WhatsApp (for Orders) *</label>
                          <input 
                            type="text" 
                            value={phone} 
                            onChange={(e) => setPhone(e.target.value)} 
                            placeholder="e.g. +44 7700 900123" 
                            className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-orange-500 font-mono font-bold text-sm" 
                            required 
                          />
                        </div>
                      </div>

                      {!currentUser && (
                        <div>
                          <label className="block text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1.5">
                            Chef Area Password (optional, default: demo123)
                          </label>
                          <input 
                            type="password" 
                            value={password} 
                            onChange={(e) => setPassword(e.target.value)} 
                            placeholder="Choose a password for your MESA UK Chef account" 
                            className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-orange-500 font-bold text-sm" 
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                        <div>
                          <label className="block text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1.5 whitespace-nowrap">Cuisine Flag</label>
                          <div className="flex items-center gap-2 p-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus-within:ring-2 focus-within:ring-emerald-500">
                            <CountryFlag flag={nationality} title={countryName} size="sm" />
                            <input 
                              type="text" 
                              value={nationality} 
                              onChange={(e) => setNationality(e.target.value)} 
                              placeholder="e.g. 🇬🇧" 
                              className="w-full bg-transparent outline-none font-bold text-sm text-center" 
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1.5 whitespace-nowrap">Cuisine Origin</label>
                          <input 
                            type="text" 
                            value={countryName} 
                            onChange={(e) => setCountryName(e.target.value)} 
                            placeholder="e.g. Nigeria, Italy, India" 
                            className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-emerald-500 font-bold text-sm" 
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1.5 whitespace-nowrap">Continent</label>
                          <select
                            value={continent}
                            onChange={(e) => setContinent(e.target.value as Continent)}
                            className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-emerald-500 font-bold text-xs"
                          >
                            <option value="Europa">Europe</option>
                            <option value="Africa">Africa</option>
                            <option value="Asia">Asia</option>
                            <option value="Americhe">Americas</option>
                            <option value="Oceania">Oceania</option>
                          </select>
                        </div>
                      </div>

                      <div className="space-y-2.5 bg-orange-50/50 border border-orange-100 rounded-2xl p-4">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <label className="block text-[9px] font-black text-gray-600 uppercase tracking-widest">
                            Kitchen Location — United Kingdom (UK) *
                          </label>
                          <span className="text-[9px] font-black uppercase tracking-wider bg-orange-100 text-orange-800 px-2.5 py-0.5 rounded-full">
                            🇬🇧 United Kingdom
                          </span>
                        </div>
                        <select
                          value={findUkCity(location)?.name || ''}
                          onChange={(e) => {
                            const chosen = UK_CITIES.find(c => c.name === e.target.value);
                            if (chosen) {
                              setLocation(`${chosen.name}, UK (${chosen.postcodePrefix})`);
                              setErrorMsg('');
                            }
                          }}
                          className="w-full p-3.5 bg-white border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-orange-500 font-bold text-xs text-gray-900"
                        >
                          <option value="">-- Select a UK city --</option>
                          {UK_CITIES.map(c => (
                            <option key={c.name} value={c.name}>
                              {c.name}, UK • {c.postcodePrefix} ({c.region})
                            </option>
                          ))}
                        </select>
                        <input 
                          type="text" 
                          value={location} 
                          onChange={(e) => setLocation(e.target.value)} 
                          placeholder="e.g. London, UK (E1 6AN) or Manchester, UK" 
                          className="w-full p-4 bg-white border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-orange-500 font-bold text-sm" 
                          required 
                        />
                        <p className="text-[10px] text-gray-500 font-medium">
                          Specify your UK city, neighbourhood, or postcode prefix so nearby customers can find your kitchen.
                        </p>
                      </div>

                      <div>
                        <label className="block text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Chef Bio &amp; Culinary Story</label>
                        <textarea 
                          value={bio} 
                          onChange={(e) => setBio(e.target.value)} 
                          placeholder="Tell customers about your passion for cooking, your family recipes, and what makes your kitchen special..." 
                          rows={3} 
                          className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-orange-500 font-medium text-sm resize-none" 
                        />
                      </div>
                   </div>
                </div>
              )}

              {/* STEP 2: Profile & Kitchen Photos */}
              {step === 2 && (
                <div className="animate-fade-in text-left space-y-6">
                   <div className="border-b border-gray-100 pb-4">
                     <h3 className="text-xl sm:text-2xl font-black italic tracking-tight text-gray-900 flex items-center gap-2.5">
                        <Camera className="w-6 h-6 text-orange-600" /> Profile &amp; Kitchen Photos
                     </h3>
                     <p className="text-xs text-gray-500 font-medium mt-1">Upload or link your chef portrait and photos of your cooking space.</p>
                   </div>

                   <div className="space-y-6">
                      {/* Avatar Upload */}
                      <ImagePickerBox
                        variant="avatar"
                        value={avatarUrl}
                        onChange={setAvatarUrl}
                        fallbackImage="https://images.unsplash.com/photo-1577219491135-ce391730fb2c?auto=format&fit=crop&w=400&q=80"
                        label="Chef Profile Photo *"
                        helperText="Upload a photo from your device or paste an image URL for your public profile."
                      />

                      {/* Kitchen Photos */}
                      <div>
                        <label className="block text-[9px] font-black text-gray-500 uppercase tracking-widest mb-2">Kitchen / Cooking Space Photos</label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          {kitchenPhotos.map((photo, idx) => (
                            <div key={idx} className="relative group rounded-2xl overflow-hidden border border-gray-200 h-28 bg-gray-100">
                              <img src={photo} alt={`Kitchen ${idx}`} className="w-full h-full object-cover" />
                              <button 
                                type="button"
                                onClick={() => setKitchenPhotos(prev => prev.filter((_, i) => i !== idx))}
                                className="absolute top-2 right-2 p-1.5 bg-red-600 text-white rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                          <label className="border-2 border-dashed border-gray-300 hover:border-orange-500 rounded-2xl h-28 flex flex-col items-center justify-center p-3 text-center cursor-pointer transition-colors bg-gray-50 hover:bg-orange-50/30">
                            <Upload className="w-6 h-6 text-gray-400 mb-1" />
                            <span className="text-[10px] font-black text-gray-600 uppercase">Add Photo</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                handleKitchenPhotoUpload(e);
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </div>
                      </div>

                      {/* Specialties Tags */}
                      <div>
                        <label className="block text-[9px] font-black text-gray-500 uppercase tracking-widest mb-2">Culinary Specialty Tags</label>
                        <div className="flex flex-wrap gap-2 mb-3">
                          {specialties.map((spec, i) => (
                            <span key={i} className="px-3 py-1.5 bg-orange-100 text-orange-800 border border-orange-200 rounded-xl text-xs font-black flex items-center gap-1.5">
                              {spec}
                              <button onClick={() => handleRemoveSpecialty(spec)} className="text-orange-600 hover:text-red-600">
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <input 
                            type="text" 
                            value={newSpecialty} 
                            onChange={(e) => setNewSpecialty(e.target.value)} 
                            placeholder="Add a specialty (e.g. Jollof Rice, Curry, Fresh Pasta...)" 
                            className="flex-1 p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold" 
                          />
                          <button 
                            type="button" 
                            onClick={handleAddSpecialty}
                            className="px-4 py-3 bg-black text-white font-black text-xs uppercase tracking-wider rounded-xl hover:bg-orange-600"
                          >
                            Add
                          </button>
                        </div>
                      </div>
                   </div>
                </div>
              )}

              {/* STEP 3: UK Documents & Self-Declarations */}
              {step === 3 && (
                <div className="animate-fade-in text-left space-y-6">
                   <div className="border-b border-gray-100 pb-4">
                     <h3 className="text-xl sm:text-2xl font-black italic tracking-tight text-gray-900 flex items-center gap-2.5">
                        <ShieldCheck className="w-6 h-6 text-green-600" /> UK Documents &amp; Self-Declarations
                     </h3>
                     <p className="text-xs text-gray-500 font-medium mt-1">
                       Upload your required self-declared documents. MESA does not perform physical kitchen inspections: food hygiene, UK allergen disclosures, and tax compliance remain strictly your sole responsibility as an independent chef.
                     </p>
                   </div>

                   <div className="space-y-4">
                      {/* Photo ID */}
                      <div className="p-5 border border-gray-200 rounded-3xl bg-gray-50 hover:border-orange-500/50 transition-all">
                        <div className="flex items-center justify-between gap-4 mb-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-blue-100 text-blue-700 rounded-xl flex items-center justify-center font-bold">
                              <FileText className="w-5 h-5" />
                            </div>
                            <div>
                              <h4 className="font-extrabold text-sm text-gray-900">1. Photo ID / Passport / UK Driving Licence</h4>
                              <p className="text-[10px] text-gray-500 font-bold uppercase">Valid government-issued ID copy</p>
                            </div>
                          </div>
                          
                          <label className="px-3.5 py-2 bg-black hover:bg-orange-600 text-white rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition-all shrink-0">
                            Upload File
                            <input type="file" accept=".pdf,.png,.jpg,.jpeg" className="hidden" onChange={handleDocumentFileUpload('id_card', 'Photo ID / Passport')} />
                          </label>
                        </div>

                        {documents.find(d => d.type === 'id_card') ? (
                          <div className="flex items-center justify-between p-3 bg-white rounded-2xl border border-gray-200 text-xs">
                            <div className="flex items-center gap-2 truncate">
                              <FileCheck className="w-4 h-4 text-green-600 shrink-0" />
                              <span className="font-mono font-bold text-gray-800 truncate">{documents.find(d => d.type === 'id_card')?.fileName}</span>
                              <span className="text-[9px] text-gray-400">({documents.find(d => d.type === 'id_card')?.fileSize})</span>
                            </div>
                            <span className="text-[9px] font-black uppercase bg-green-100 text-green-700 px-2 py-0.5 rounded-md shrink-0">
                              Ready
                            </span>
                          </div>
                        ) : (
                          <p className="text-[11px] text-amber-700 bg-amber-50 p-2.5 rounded-xl border border-amber-200 flex items-center gap-1.5 font-bold">
                            <AlertCircle className="w-4 h-4 shrink-0" /> Photo ID pending upload
                          </p>
                        )}
                      </div>

                      {/* Food Hygiene Level 2 */}
                      <div className="p-5 border border-gray-200 rounded-3xl bg-gray-50 hover:border-orange-500/50 transition-all">
                        <div className="flex items-center justify-between gap-4 mb-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-green-100 text-green-700 rounded-xl flex items-center justify-center font-bold">
                              <ShieldCheck className="w-5 h-5" />
                            </div>
                            <div>
                              <h4 className="font-extrabold text-sm text-gray-900">2. Level 2 Food Hygiene &amp; Safety Certificate</h4>
                              <p className="text-[10px] text-gray-500 font-bold uppercase">Recommended for home food businesses in the UK</p>
                            </div>
                          </div>

                          <label className="px-3.5 py-2 bg-black hover:bg-orange-600 text-white rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition-all shrink-0">
                            Upload Certificate
                            <input type="file" accept=".pdf,.png,.jpg,.jpeg" className="hidden" onChange={handleDocumentFileUpload('haccp_certificate', 'Level 2 Food Hygiene Certificate')} />
                          </label>
                        </div>

                        {documents.find(d => d.type === 'haccp_certificate') ? (
                          <div className="flex items-center justify-between p-3 bg-white rounded-2xl border border-gray-200 text-xs">
                            <div className="flex items-center gap-2 truncate">
                              <FileCheck className="w-4 h-4 text-green-600 shrink-0" />
                              <span className="font-mono font-bold text-gray-800 truncate">{documents.find(d => d.type === 'haccp_certificate')?.fileName}</span>
                              <span className="text-[9px] text-gray-400">({documents.find(d => d.type === 'haccp_certificate')?.fileSize})</span>
                            </div>
                            <span className="text-[9px] font-black uppercase bg-green-100 text-green-700 px-2 py-0.5 rounded-md shrink-0">
                              Ready
                            </span>
                          </div>
                        ) : (
                          <p className="text-[11px] text-amber-700 bg-amber-50 p-2.5 rounded-xl border border-amber-200 flex items-center gap-1.5 font-bold">
                            <AlertCircle className="w-4 h-4 shrink-0" /> Food Hygiene certificate pending upload
                          </p>
                        )}
                      </div>

                      {/* 3. Local Council Registration & Tax Details */}
                      <div className="p-5 bg-gray-50 border border-gray-200 rounded-3xl space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <h4 className="font-black text-sm text-gray-900">
                              3. Local Council Food Business Registration &amp; Tax Details (Recommended)
                            </h4>
                            <p className="text-[11px] text-gray-500">
                              Upload your UK Local Council Food Business Registration / FSA rating proof and enter your UTR or VAT number if applicable.
                            </p>
                          </div>
                          <label className="px-4 py-2.5 bg-black hover:bg-orange-600 text-white hover:text-black rounded-xl text-[10px] font-black uppercase tracking-wider cursor-pointer transition-colors flex items-center gap-1.5 shrink-0 self-start sm:self-auto">
                            <Upload className="w-3.5 h-3.5" /> Upload Council Proof
                            <input
                              type="file"
                              accept="image/*,.pdf"
                              className="hidden"
                              onChange={handleDocumentFileUpload('scia_iad', 'Local Council Food Business Registration')}
                            />
                          </label>
                        </div>

                        {documents.some((d) => d.type === 'scia_iad') && (
                          <div className="p-3 bg-white rounded-2xl border border-green-200 flex items-center justify-between text-xs">
                            <span className="font-bold text-green-800 truncate">
                              ✓ {documents.find((d) => d.type === 'scia_iad')?.fileName}
                            </span>
                            <span className="text-[10px] font-black text-green-700 bg-green-100 px-2 py-0.5 rounded-full">
                              Uploaded
                            </span>
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1">
                              Local Council Ref / FSA ID (optional)
                            </label>
                            <input
                              type="text"
                              value={sciaIadProtocol}
                              onChange={(e) => setSciaIadProtocol(sanitizeInputLive(e.target.value, 80))}
                              placeholder="e.g. COUNCIL-LDN-2026-00123"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white text-xs font-bold outline-none focus:ring-2 focus:ring-orange-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-black text-gray-500 uppercase tracking-wider mb-1">
                              UK UTR / VAT Number (if applicable)
                            </label>
                            <input
                              type="text"
                              value={vatNumber}
                              onChange={(e) => setVatNumber(sanitizeInputLive(e.target.value, 32))}
                              placeholder="e.g. GB123456789"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white text-xs font-bold outline-none focus:ring-2 focus:ring-orange-500"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Uploaded Files Summary */}
                      {documents.length > 0 && (
                        <div className="p-4 bg-white border border-gray-200 rounded-3xl space-y-2">
                          <h5 className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">Attached Files ({documents.length})</h5>
                          {documents.map(doc => (
                            <div key={doc.id} className="flex items-center justify-between p-2.5 bg-gray-50 rounded-xl text-xs border border-gray-100">
                              <div className="flex items-center gap-2 min-w-0">
                                <FileText className="w-4 h-4 text-orange-600 shrink-0" />
                                <span className="font-bold text-gray-900 truncate">{doc.title}</span>
                                <span className="text-[10px] font-mono text-gray-400 hidden sm:inline">({doc.fileName})</span>
                              </div>
                              <button onClick={() => handleRemoveDoc(doc.id)} className="p-1 text-gray-400 hover:text-red-600">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="p-4 bg-orange-50 border border-orange-200 rounded-2xl flex items-start gap-3">
                         <input
                           type="checkbox"
                           id="terms-check"
                           checked={foodSafetyAccepted}
                           onChange={(e) => setFoodSafetyAccepted(e.target.checked)}
                           className="w-5 h-5 mt-0.5 accent-orange-600 rounded-md shrink-0"
                         />
                         <label htmlFor="terms-check" className="text-xs font-bold text-gray-800 leading-relaxed cursor-pointer">
                           I declare that the information provided is accurate, that I operate in compliance with UK Food Standards Agency (FSA) hygiene and 14-allergen regulations, that I am solely responsible for food preparation and safety, and that MESA acts strictly as a technology intermediary.
                         </label>
                      </div>
                   </div>
                </div>
              )}

              {/* STEP 4: Availability & Schedule */}
              {step === 4 && (
                <div className="animate-fade-in text-left space-y-6">
                   <div className="border-b border-gray-100 pb-4">
                     <h3 className="text-xl sm:text-2xl font-black italic tracking-tight text-gray-900 flex items-center gap-2.5">
                        <CalendarDays className="w-6 h-6 text-orange-600" /> Availability &amp; Cooking Hours
                     </h3>
                     <p className="text-xs text-gray-500 font-medium mt-1">
                       Select the days of the week you plan to cook and set your preferred time slots for orders.
                     </p>
                   </div>

                   {/* Quick Presets for Days */}
                   <div className="space-y-3">
                     <div className="flex items-center justify-between flex-wrap gap-2">
                       <label className="block text-[10px] font-black text-gray-500 uppercase tracking-widest">
                         1. Select Active Days ({selectedDays.length}/7 Active) *
                       </label>
                       <div className="flex gap-1.5">
                         <button 
                           type="button" 
                           onClick={() => setPresetDays('all')}
                           className="text-[9px] font-black uppercase px-2.5 py-1 bg-gray-100 hover:bg-orange-100 hover:text-orange-800 text-gray-700 rounded-lg transition-colors"
                         >
                           All (7/7)
                         </button>
                         <button 
                           type="button" 
                           onClick={() => setPresetDays('weekdays')}
                           className="text-[9px] font-black uppercase px-2.5 py-1 bg-gray-100 hover:bg-orange-100 hover:text-orange-800 text-gray-700 rounded-lg transition-colors"
                         >
                           Mon–Fri
                         </button>
                         <button 
                           type="button" 
                           onClick={() => setPresetDays('weekend')}
                           className="text-[9px] font-black uppercase px-2.5 py-1 bg-gray-100 hover:bg-orange-100 hover:text-orange-800 text-gray-700 rounded-lg transition-colors"
                         >
                           Sat–Sun
                         </button>
                       </div>
                     </div>

                     {/* Weekdays Interactive Buttons */}
                     <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                       {WEEKDAYS.map(day => {
                         const isSelected = selectedDays.includes(day.id);
                         return (
                           <button
                             key={day.id}
                             type="button"
                             onClick={() => toggleDay(day.id)}
                             className={`p-2 sm:p-3 rounded-2xl flex flex-col items-center justify-center border transition-all text-center ${
                               isSelected 
                                 ? 'bg-black text-white border-black shadow-md scale-[1.02]' 
                                 : 'bg-gray-50 text-gray-400 border-gray-200 hover:border-gray-300'
                             }`}
                           >
                             <span className="text-[10px] font-black uppercase tracking-wider hidden sm:inline">{day.short}</span>
                             <span className="text-xs font-black uppercase sm:hidden">{day.flag}</span>
                             <div className={`w-2 h-2 rounded-full mt-1.5 ${isSelected ? 'bg-orange-500' : 'bg-gray-300'}`} />
                           </button>
                         );
                       })}
                     </div>
                     {selectedDays.length === 0 && (
                       <p className="text-[11px] text-amber-700 font-bold bg-amber-50 p-2.5 rounded-xl border border-amber-200 flex items-center gap-1.5">
                         <AlertCircle className="w-4 h-4" /> Please select at least one active cooking day for your chef profile.
                       </p>
                     )}
                   </div>

                   {/* Time Slots Selector */}
                   <div className="space-y-3 pt-2">
                     <label className="block text-[10px] font-black text-gray-500 uppercase tracking-widest">
                       2. Preferred Time Slots for Preparation &amp; Pickup/Delivery
                     </label>

                     <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                       {PRESET_TIME_SLOTS.map(slotItem => {
                         const isSlotActive = selectedSlots.includes(slotItem.slot);
                         const IconComponent = slotItem.icon;
                         return (
                           <div
                             key={slotItem.id}
                             onClick={() => toggleSlot(slotItem.slot)}
                             className={`p-4 rounded-2xl border-2 cursor-pointer transition-all flex items-start gap-3 ${
                               isSlotActive 
                                 ? 'border-orange-500 bg-orange-50/50 shadow-sm' 
                                 : 'border-gray-200 bg-gray-50/60 hover:border-gray-300'
                             }`}
                           >
                             <div className={`p-2.5 rounded-xl shrink-0 ${isSlotActive ? 'bg-orange-600 text-black' : 'bg-gray-200 text-gray-600'}`}>
                               <IconComponent className="w-5 h-5" />
                             </div>
                             <div className="flex-1 min-w-0">
                               <div className="flex items-center justify-between">
                                 <h5 className="font-extrabold text-xs text-gray-900">{slotItem.label}</h5>
                                 <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md ${isSlotActive ? 'bg-orange-200 text-orange-900' : 'bg-gray-200 text-gray-600'}`}>
                                   {slotItem.slot}
                                 </span>
                               </div>
                               <p className="text-[10px] text-gray-500 font-medium mt-1 leading-snug">{slotItem.desc}</p>
                             </div>
                           </div>
                         );
                       })}
                     </div>

                     {/* Custom Time Range Picker */}
                     <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl space-y-3">
                       <label className="block text-[9px] font-black text-gray-500 uppercase tracking-widest">
                         Or Add a Custom Time Slot
                       </label>
                       <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                         <div className="flex items-center gap-1.5 bg-white px-3 py-2 border border-gray-200 rounded-xl text-xs font-bold text-gray-800">
                           <span>From</span>
                           <input 
                             type="time" 
                             value={customSlotStart} 
                             onChange={(e) => setCustomSlotStart(e.target.value)} 
                             className="bg-transparent font-mono outline-none cursor-pointer"
                           />
                         </div>
                         <div className="flex items-center gap-1.5 bg-white px-3 py-2 border border-gray-200 rounded-xl text-xs font-bold text-gray-800">
                           <span>To</span>
                           <input 
                             type="time" 
                             value={customSlotEnd} 
                             onChange={(e) => setCustomSlotEnd(e.target.value)} 
                             className="bg-transparent font-mono outline-none cursor-pointer"
                           />
                         </div>
                         <button
                           type="button"
                           onClick={handleAddCustomSlot}
                           className="px-4 py-2.5 bg-black hover:bg-orange-600 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all"
                         >
                           <Plus className="w-3.5 h-3.5" /> Add
                         </button>
                       </div>
                     </div>

                     {/* Active Slots Tags */}
                     {selectedSlots.length > 0 && (
                       <div className="flex flex-wrap gap-2 pt-1">
                         <span className="text-[10px] font-bold text-gray-400 uppercase py-1">Active Slots:</span>
                         {selectedSlots.map(slotStr => (
                           <span key={slotStr} className="inline-flex items-center gap-1.5 px-3 py-1 bg-black text-white rounded-xl text-xs font-mono font-bold">
                             <Clock className="w-3 h-3 text-orange-400" /> {slotStr}
                             <button type="button" onClick={() => handleRemoveSlot(slotStr)} className="text-gray-400 hover:text-red-400 ml-1">
                               <X className="w-3 h-3" />
                             </button>
                           </span>
                         ))}
                       </div>
                     )}
                   </div>

                   {/* Weekly Schedule Visual Matrix */}
                   <div className="p-5 bg-gray-900 text-white rounded-3xl space-y-3">
                     <div className="flex items-center justify-between border-b border-white/10 pb-2">
                       <span className="text-xs font-black uppercase tracking-wider text-orange-400 flex items-center gap-2">
                         <Calendar className="w-4 h-4" /> Weekly Schedule Preview
                       </span>
                       <span className="text-[10px] font-mono text-gray-400">
                         {selectedDays.length} Active Days • {selectedSlots.length} Slots
                       </span>
                     </div>

                     <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                       {WEEKDAYS.map(day => {
                         const isActive = selectedDays.includes(day.id);
                         return (
                           <div key={day.id} className={`p-2.5 rounded-xl border flex items-center justify-between ${
                             isActive ? 'bg-white/5 border-orange-500/30 text-white' : 'bg-transparent border-white/5 text-gray-600'
                           }`}>
                             <div className="flex items-center gap-2 font-bold">
                               <span className={`w-2 h-2 rounded-full ${isActive ? 'bg-green-400' : 'bg-gray-600'}`} />
                               <span>{day.label}</span>
                             </div>
                             <span className={`text-[10px] font-mono ${isActive ? 'text-orange-300 font-bold' : 'text-gray-600'}`}>
                               {isActive ? (selectedSlots.join(' | ') || 'Open') : 'Closed'}
                             </span>
                           </div>
                         );
                       })}
                     </div>
                   </div>
                </div>
              )}

              {/* STEP 5: First Signature Dish & Submit */}
              {step === 5 && (
                <div className="animate-fade-in text-left space-y-6">
                   <div className="border-b border-gray-100 pb-4">
                     <h3 className="text-xl sm:text-2xl font-black italic tracking-tight text-gray-900 flex items-center gap-2.5">
                        <Sparkles className="w-6 h-6 text-purple-600" /> Your First Dish to Publish
                     </h3>
                     <p className="text-xs text-gray-500 font-medium mt-1">Add your signature dish to launch your menu on MESA UK.</p>
                   </div>

                   <div className="space-y-4">
                      <div>
                        <label className="block text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Signature Dish Name *</label>
                        <input 
                          type="text" 
                          maxLength={TEXT_LIMITS.DISH_NAME}
                          value={proposedDishName} 
                          onChange={(e) => setProposedDishName(sanitizeInputLive(e.target.value, TEXT_LIMITS.DISH_NAME))} 
                          placeholder="e.g. Smoky Party Jollof Rice with Grilled Chicken" 
                          className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-orange-500 font-bold text-sm" 
                          required 
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Proposed Price (£) *</label>
                          <input 
                            type="number" 
                            step="0.50"
                            min="1"
                            value={proposedDishPrice > 0 ? proposedDishPrice : ''} 
                            onChange={(e) => setProposedDishPrice(parseFloat(e.target.value) || 0)} 
                            placeholder="e.g. 14.50" 
                            className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-orange-500 font-mono font-bold text-sm" 
                            required 
                          />
                        </div>

                        <div>
                          <label className="block text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Selected Availability</label>
                          <div className="p-3.5 bg-orange-50 border border-orange-200 rounded-2xl text-xs font-bold text-orange-950 flex items-center gap-2">
                            <CalendarDays className="w-4 h-4 text-orange-600 shrink-0" />
                            <span>{selectedDays.length} days/wk ({selectedSlots.join(', ') || 'Open slots'})</span>
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Description &amp; Key Ingredients *</label>
                        <textarea 
                          maxLength={TEXT_LIMITS.DISH_DESC}
                          value={proposedDishDesc} 
                          onChange={(e) => setProposedDishDesc(sanitizeInputLive(e.target.value, TEXT_LIMITS.DISH_DESC))} 
                          placeholder="Describe how you prepare the dish, key ingredients, and flavours..." 
                          rows={3} 
                          className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-orange-500 font-medium text-sm resize-none" 
                          required 
                        />
                      </div>

                      <ImagePickerBox
                        variant="card"
                        value={proposedDishImage}
                        onChange={setProposedDishImage}
                        label="First Dish Photo (optional)"
                        helperText="Upload a real photo of your dish or paste an image link."
                      />

                      <AllergensPicker
                        selected={proposedDishAllergens}
                        onChange={setProposedDishAllergens}
                        label="First Dish Allergens (UK 14 Allergens)"
                        helperText="Select any allergens present in this dish so customers are clearly informed."
                      />

                      {/* Summary Box */}
                      <div className="p-5 bg-gray-900 text-white rounded-3xl space-y-3">
                        <div className="flex items-center justify-between text-xs border-b border-white/10 pb-2">
                          <span className="text-gray-400 font-bold uppercase text-[9px]">Applicant Chef</span>
                          <span className="font-bold text-orange-400">{fullName} ({brandName})</span>
                        </div>
                        <div className="flex items-center justify-between text-xs border-b border-white/10 pb-2">
                          <span className="text-gray-400 font-bold uppercase text-[9px]">Location &amp; Contact</span>
                          <span className="font-bold text-white">{location} • {phone}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs border-b border-white/10 pb-2">
                          <span className="text-gray-400 font-bold uppercase text-[9px]">Active Schedule</span>
                          <span className="font-bold text-amber-300">{selectedDays.length} days/wk ({selectedSlots.length} time slots)</span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-gray-400 font-bold uppercase text-[9px]">Attached Documents</span>
                          <span className="font-bold text-green-400">{documents.length} Files Ready for Review</span>
                        </div>
                      </div>
                   </div>
                </div>
              )}

              {errorMsg && (
                <div className="mt-6 p-4 bg-red-50 border border-red-200 rounded-2xl text-xs font-bold text-red-600 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Sticky Action Navigation Bar */}
        <div className="shrink-0 sticky bottom-0 z-20 bg-white border-t border-gray-200 px-5 sm:px-8 pt-3.5 pb-sticky-safe shadow-[0_-6px_20px_-8px_rgba(0,0,0,0.12)]">
          {isSuccess ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[48px] px-6 py-3 bg-black text-white font-black uppercase tracking-widest text-xs rounded-2xl hover:bg-orange-600 transition-all shadow-xl"
            >
              Close &amp; Track Application
            </button>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  step > 1 ? setStep(step - 1) : onClose();
                }}
                className="min-h-[44px] px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-black uppercase tracking-widest text-xs rounded-2xl transition-colors"
              >
                {step === 1 ? 'Cancel' : 'Back'}
              </button>

              {step < 5 ? (
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="flex-1 sm:flex-none min-h-[44px] px-7 py-2.5 bg-black text-white rounded-2xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 hover:bg-orange-600 transition-all shadow-xl active:scale-95"
                >
                  <span>Continue ({step}/5)</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                  className="flex-1 sm:flex-none min-h-[44px] px-7 py-2.5 bg-orange-600 hover:bg-orange-500 text-black rounded-2xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 transition-all shadow-xl shadow-orange-600/30 active:scale-95 disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span>Submitting Application...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 stroke-[3] shrink-0" />
                      <span>Submit Final Application</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
