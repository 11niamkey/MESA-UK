// Staff admin account emails. Passwords live only in Firebase Authentication
// (never in this repo or in Firestore). Sign in at /mesa-staff.
export const ADMIN_EMAIL = 'mesadmin@gmail.com';
export const ADMIN_EMAILS = ['mesadmin@gmail.com', 'mesaadmin@gmail.com'] as const;

export const isAdminEmail = (email?: string | null): boolean => {
  const normalized = (email || '').trim().toLowerCase();
  return (ADMIN_EMAILS as readonly string[]).includes(normalized);
};
