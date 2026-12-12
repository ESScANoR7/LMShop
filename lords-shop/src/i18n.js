import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

const LOCALE_LOADERS = {
  ua: () => import('./locales/ua.json'),
  en: () => import('./locales/en.json'),
  de: () => import('./locales/de.json'),
};

export function normalizeLang(lang) {
  const raw = String(lang || 'ua').trim().toLowerCase();
  if (raw === 'uk' || raw.startsWith('uk-') || raw === 'ua') return 'ua';
  if (raw === 'de' || raw.startsWith('de-')) return 'de';
  if (raw === 'en' || raw.startsWith('en-')) return 'en';
  return 'ua';
}

const savedLang = normalizeLang(
  (typeof window !== 'undefined' && localStorage.getItem('i18nextLng')) || 'ua'
);

export async function ensureLocaleLoaded(lang) {
  const code = normalizeLang(lang);
  if (i18n.hasResourceBundle(code, 'translation')) return code;
  const loader = LOCALE_LOADERS[code] || LOCALE_LOADERS.ua;
  const mod = await loader();
  const data = mod.default || mod;
  i18n.addResourceBundle(code, 'translation', data, true, true);
  return code;
}

i18n.use(initReactI18next).init({
  resources: {},
  lng: savedLang,
  fallbackLng: savedLang,
  interpolation: {
    escapeValue: false,
  },
  react: {
    useSuspense: false,
  },
});

const originalChangeLanguage = i18n.changeLanguage.bind(i18n);
i18n.changeLanguage = async (lng, callback) => {
  const code = normalizeLang(lng);
  try {
    await ensureLocaleLoaded(code);
    if (typeof window !== 'undefined') {
      localStorage.setItem('i18nextLng', code);
    }
  } catch (err) {
    console.error('Failed to load locale:', code, err);
  }
  return originalChangeLanguage(code, callback);
};

export const i18nReady = ensureLocaleLoaded(savedLang)
  .then(() => originalChangeLanguage(savedLang))
  .catch((err) => {
    console.error('Initial locale load failed:', err);
  });

export default i18n;
