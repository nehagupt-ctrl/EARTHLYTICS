import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../locales/en.json';
import kn from '../locales/kn.json';
import hi from '../locales/hi.json';

export type SupportedLanguage = 'en' | 'kn' | 'hi';

export const LANGUAGE_STORAGE_KEY = 'earthlytics_lang_v1';

export const SUPPORTED_LANGUAGES: ReadonlyArray<{
  code: SupportedLanguage;
  nativeLabel: string;
  englishName: string;
}> = [
  { code: 'en', nativeLabel: 'EN', englishName: 'English' },
  { code: 'kn', nativeLabel: 'ಕನ್ನಡ', englishName: 'Kannada' },
  { code: 'hi', nativeLabel: 'हिंदी', englishName: 'Hindi' },
];

function isSupportedLanguage(value: string | null | undefined): value is SupportedLanguage {
  return value === 'en' || value === 'kn' || value === 'hi';
}

function getInitialLanguage(): SupportedLanguage {
  try {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (isSupportedLanguage(saved)) return saved;
    }
  } catch {
    // Ignore storage access errors in private/restricted browsers
  }
  return 'en';
}

function syncDocumentLang(lang: SupportedLanguage) {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
  }
}

const initialLanguage = getInitialLanguage();
syncDocumentLang(initialLanguage);

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    kn: { translation: kn },
    hi: { translation: hi },
  },
  lng: initialLanguage,
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export function setAppLanguage(lang: SupportedLanguage) {
  const next: SupportedLanguage = isSupportedLanguage(lang) ? lang : 'en';
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    }
  } catch {
    // Ignore storage errors
  }
  syncDocumentLang(next);
  void i18n.changeLanguage(next);
}

export default i18n;
