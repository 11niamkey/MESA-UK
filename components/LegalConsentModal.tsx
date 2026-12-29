import React from 'react';
import { X, ShieldCheck, FileText, Printer, AlertTriangle, CheckCircle2 } from 'lucide-react';

export const MESA_LEGAL_POLICY_VERSION = 'v1.0-UK-2026-12';

interface LegalConsentModalProps {
  isOpen: boolean;
  onClose: () => void;
  role: 'client' | 'chef';
}

export const LegalConsentModal: React.FC<LegalConsentModalProps> = ({
  isOpen,
  onClose,
  role,
}) => {
  if (!isOpen) return null;

  const handlePrintPdf = () => {
    const printWin = window.open('', '_blank', 'width=900,height=750');
    if (!printWin) {
      window.print();
      return;
    }
    printWin.document.write(`
      <!doctype html>
      <html lang="en-GB">
        <head>
          <meta charset="utf-8" />
          <title>MESA Home UK — Privacy Policy, Terms & Liability Disclaimer (${MESA_LEGAL_POLICY_VERSION})</title>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.55; color: #111; max-width: 780px; margin: 28px auto; padding: 0 20px; font-size: 13px; }
            h1 { font-size: 20px; color: #ea580c; border-bottom: 2px solid #ea580c; padding-bottom: 8px; }
            h2 { font-size: 15px; margin-top: 20px; color: #111; }
            .box { background: #fff7ed; border: 1px solid #fdba74; border-radius: 10px; padding: 12px 14px; margin: 14px 0; }
            .meta { font-size: 11px; color: #555; margin-bottom: 16px; }
            ul { padding-left: 20px; }
            li { margin-bottom: 6px; }
          </style>
        </head>
        <body>
          <h1>MESA Home UK (uk.mesahome.app) — Privacy Policy, Terms of Use & Liability Disclaimer</h1>
          <p class="meta">Policy Version: ${MESA_LEGAL_POLICY_VERSION} · Role: ${role === 'chef' ? 'Independent Home Chef' : 'Customer'} · Draft prepared for legal & tax review.</p>

          <div class="box">
            <strong>1. MESA'S ROLE AS A TECHNOLOGY INTERMEDIARY ONLY</strong><br/>
            MESA Home UK (uk.mesahome.app) operates strictly as a technology intermediary platform connecting independent home chefs and customers. MESA does NOT prepare, handle, store, transport, or sell food directly, does NOT perform physical kitchen inspections, and does NOT issue food hygiene certifications or warranties.
          </div>

          <h2>2. Exclusion of Liability</h2>
          <ul>
            <li>The preparation, sale, collection, or delivery agreement is solely and directly between the independent Chef and the Customer.</li>
            <li>MESA accepts no legal, food safety, hygiene, civil, or tax liability regarding food quality, freshness, storage, allergens, preparation, or pickup/delivery.</li>
            <li>Any documents uploaded by a Chef (e.g. Photo ID, Level 2 Food Hygiene, Local Council Food Business Registration) are self-declared under the Chef's sole responsibility.</li>
          </ul>

          <h2>3. Customer Responsibilities</h2>
          <ul>
            <li>Customers acknowledge MESA's strict intermediary role and that dishes are cooked by independent home chefs.</li>
            <li>If you have any food allergies or intolerances, you agree to check declared allergens and always verify directly with the Chef before consuming any dish.</li>
          </ul>

          <h2>4. Independent Chef Responsibilities</h2>
          <ul>
            <li>The Chef operates as a fully independent food business and is solely responsible for compliance with all UK food safety and hygiene laws (UK Food Standards Agency — FSA, Local Council Food Business Registration, Food Hygiene standards, and UK 14 Allergens disclosures) as well as all UK tax (HMRC/UTR/VAT) and insurance obligations.</li>
            <li>The Chef agrees to indemnify and hold MESA harmless from any claim, fine, or liability arising from the preparation, storage, sale, collection, or delivery of their dishes.</li>
          </ul>

          <h2>5. Privacy Notice (UK GDPR & Data Protection Act 2018)</h2>
          <ul>
            <li><strong>Data collected:</strong> name, email, phone number, delivery/pickup addresses, order history, reviews, push notification tokens, and (for Chefs) photos, menus, and self-declared documents.</li>
            <li><strong>Purpose:</strong> account management, marketplace operation, order communications, service notifications, and legal compliance. We never sell personal data for advertising.</li>
            <li><strong>Your rights:</strong> you may access, update, or delete your account and personal data at any time from your Personal Area or by contacting info@mesahome.app.</li>
          </ul>
        </body>
      </html>
    `);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 250);
  };

  return (
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center p-2.5 sm:p-5 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="MESA UK Privacy Policy & Liability Disclaimer"
    >
      <div className="fixed inset-0 bg-black/75 backdrop-blur-sm animate-fade-in" onClick={onClose} />

      <div className="relative z-10 w-full max-w-2xl max-h-[90dvh] flex flex-col bg-white rounded-[2rem] shadow-2xl overflow-hidden border border-gray-200 animate-fade-in-up text-left">
        <div className="shrink-0 px-5 sm:px-6 py-4 bg-gray-50 border-b border-gray-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-orange-600 text-white flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-widest text-orange-600">
                Legal Notice · {MESA_LEGAL_POLICY_VERSION}
              </p>
              <h3 className="text-base sm:text-lg font-black text-gray-900 truncate">
                Privacy Policy &amp; Liability Disclaimer
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-full bg-white hover:bg-gray-100 text-gray-500 hover:text-gray-900 border border-gray-200 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-5 text-xs sm:text-sm text-gray-800 leading-relaxed">
          <div className="p-4 rounded-2xl bg-orange-50 border border-orange-200 space-y-1.5">
            <div className="flex items-center gap-2 text-orange-900 font-black text-xs uppercase tracking-wider">
              <AlertTriangle className="w-4 h-4 text-orange-600 shrink-0" />
              <span>1. MESA&apos;s Role: Technology Intermediary Only</span>
            </div>
            <p className="text-xs text-orange-950 font-medium leading-relaxed">
              <strong>MESA Home UK (uk.mesahome.app)</strong> operates strictly as a digital intermediary platform connecting independent home chefs and local customers. <strong>MESA does not prepare, handle, store, transport, or sell food</strong>, does not perform physical kitchen inspections, and does not issue sanitary certifications or warranties.
            </p>
          </div>

          <div className="space-y-2">
            <h4 className="font-black text-gray-900 text-sm flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-orange-600 shrink-0" />
              2. Disclaimer of Liability
            </h4>
            <ul className="list-disc pl-5 space-y-1.5 text-xs text-gray-700">
              <li>
                Every order, preparation, sale, collection, or delivery agreement is solely between the <strong>independent Chef</strong> and the <strong>Customer</strong>.
              </li>
              <li>
                MESA accepts no legal, sanitary, food safety, allergen, civil, or tax liability for dishes prepared or sold by independent chefs.
              </li>
              <li>
                Any documents uploaded by a Chef (Photo ID, Food Hygiene certificate, Local Council registration) are self-declared under the Chef&apos;s sole responsibility.
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <h4 className="font-black text-gray-900 text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-orange-600 shrink-0" />
              3. Customer Responsibilities
            </h4>
            <ul className="list-disc pl-5 space-y-1.5 text-xs text-gray-700">
              <li>
                Customers acknowledge MESA&apos;s strict intermediary role and that dishes are cooked by independent home chefs.
              </li>
              <li>
                If you have allergies or intolerances, you agree to review declared allergens and always verify directly with the Chef before consuming any dish.
              </li>
            </ul>
          </div>

          <div className={`space-y-2 p-4 rounded-2xl border ${role === 'chef' ? 'bg-emerald-50/70 border-emerald-200' : 'bg-gray-50 border-gray-200'}`}>
            <h4 className="font-black text-gray-900 text-sm flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              4. Independent Chef Declaration &amp; Indemnity
            </h4>
            <ul className="list-disc pl-5 space-y-1.5 text-xs text-gray-700">
              <li>
                The Chef operates independently and bears sole responsibility for food hygiene and safety compliance (UK Food Standards Agency — FSA, Local Council Food Business Registration, and UK 14 Allergens disclosures) as well as all UK tax (HMRC/UTR/VAT) and insurance obligations.
              </li>
              <li>
                The Chef agrees to indemnify and hold MESA harmless from any claim, fine, or liability arising from the preparation, storage, sale, collection, or delivery of their food.
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <h4 className="font-black text-gray-900 text-sm flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600 shrink-0" />
              5. Privacy Notice (UK GDPR &amp; Data Protection Act 2018)
            </h4>
            <ul className="list-disc pl-5 space-y-1.5 text-xs text-gray-700">
              <li>
                <strong>Data collected:</strong> name, email, phone number, addresses, order history, reviews, push notification tokens, and (for Chefs) photos, menus, and self-declared documents.
              </li>
              <li>
                <strong>Purpose:</strong> account management, marketplace operation, order communications, service notifications, and legal compliance. We never sell personal data for advertising.
              </li>
              <li>
                <strong>Your rights:</strong> you may access, update, or delete your account and data at any time from your Personal Area or by emailing <strong>info@mesahome.app</strong>.
              </li>
            </ul>
          </div>
        </div>

        <div className="shrink-0 px-5 sm:px-6 py-3.5 bg-gray-50 border-t border-gray-200 flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={handlePrintPdf}
            className="min-h-[42px] px-4 py-2 rounded-2xl bg-white hover:bg-orange-50 text-gray-800 border border-gray-300 font-black uppercase tracking-wider text-[11px] flex items-center gap-1.5 transition-colors"
          >
            <Printer className="w-4 h-4 text-orange-600 shrink-0" />
            <span>Print / Save PDF</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-6 py-2 rounded-2xl bg-black hover:bg-orange-600 text-white font-black uppercase tracking-wider text-xs transition-colors"
          >
            I Understand &amp; Close
          </button>
        </div>
      </div>
    </div>
  );
};
