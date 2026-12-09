import { useState, useEffect } from 'react';
import { loadBusinessSettings, getCachedSettings } from '@food/utils/businessSettings';

// Used only until Admin > Business Settings loads (or if it has no support phone/email).
const FALLBACK = { supportPhone: '7357190567', supportEmail: 'care.swaadexpress@gmail.com' };

const pick = (s) => ({
  supportPhone: s?.supportPhone || (typeof s?.phone === 'object' ? s?.phone?.number : s?.phone) || FALLBACK.supportPhone,
  supportEmail: s?.supportEmail || s?.email || FALLBACK.supportEmail,
});

/** "7357190567" -> "tel:+917357190567"; other formats are dialled as given. */
export const telHref = (phone) => {
  const digits = String(phone || '').replace(/[^\d+]/g, '');
  return /^\d{10}$/.test(digits) ? `tel:+91${digits}` : `tel:${digits}`;
};

/** Support phone and email from Admin > Business Settings. */
export const useSupportContact = () => {
  const [contact, setContact] = useState(() => pick(getCachedSettings()));

  useEffect(() => {
    let alive = true;
    loadBusinessSettings()
      .then((s) => { if (alive && s) setContact(pick(s)); })
      .catch(() => {});
    const onUpdate = () => setContact(pick(getCachedSettings()));
    window.addEventListener('businessSettingsUpdated', onUpdate);
    return () => {
      alive = false;
      window.removeEventListener('businessSettingsUpdated', onUpdate);
    };
  }, []);

  return contact;
};

export default useSupportContact;
