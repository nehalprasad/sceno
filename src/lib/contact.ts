import Constants from 'expo-constants';

/** "Contact us" for couples who want Sceno: app.json → expo.extra.contact. */
const c = (Constants.expoConfig?.extra?.contact ?? {}) as { whatsapp?: string; email?: string };

export const contact = {
  whatsapp: (text: string) => `https://wa.me/${c.whatsapp ?? ''}?text=${encodeURIComponent(text)}`,
  email: (subject: string) => `mailto:${c.email ?? ''}?subject=${encodeURIComponent(subject)}`,
};
