import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { LANGUAGE_CODES, DEFAULT_LANGUAGE } from './languages.js';

// English loaded synchronously (always-available fallback)
import commonEn from '../locales/en/common.json';
import dashboardEn from '../locales/en/dashboard.json';
import depositEn from '../locales/en/deposit.json';
import borrowEn from '../locales/en/borrow.json';
import repayEn from '../locales/en/repay.json';
import withdrawEn from '../locales/en/withdraw.json';
import explorerEn from '../locales/en/explorer.json';
import settingsEn from '../locales/en/settings.json';
import onboardingEn from '../locales/en/onboarding.json';
import tooltipsEn from '../locales/en/tooltips.json';
import docsEn from '../locales/en/docs.json';

const NAMESPACES = [
  'common',
  'dashboard',
  'deposit',
  'borrow',
  'repay',
  'withdraw',
  'explorer',
  'settings',
  'onboarding',
  'tooltips',
  'docs',
] as const;

// Lazy loaders for non-English languages
const lazyLoaders: Record<string, () => Promise<Record<string, unknown>>> = {
  th: () => import('../locales/th/index.js').then((m) => m.default),
  ko: () => import('../locales/ko/index.js').then((m) => m.default),
  ja: () => import('../locales/ja/index.js').then((m) => m.default),
  zh: () => import('../locales/zh/index.js').then((m) => m.default),
  vi: () => import('../locales/vi/index.js').then((m) => m.default),
};

// Track which languages have been loaded
const loadedLanguages = new Set<string>(['en']);

export async function loadLanguageBundle(lang: string): Promise<void> {
  if (lang === 'en' || loadedLanguages.has(lang)) return;
  const loader = lazyLoaders[lang];
  if (!loader) return;

  const bundles = await loader();
  for (const ns of NAMESPACES) {
    const resource = bundles[ns];
    if (resource) {
      i18n.addResourceBundle(lang, ns, resource, true, true);
    }
  }
  loadedLanguages.add(lang);
}

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: {
        common: commonEn,
        dashboard: dashboardEn,
        deposit: depositEn,
        borrow: borrowEn,
        repay: repayEn,
        withdraw: withdrawEn,
        explorer: explorerEn,
        settings: settingsEn,
        onboarding: onboardingEn,
        tooltips: tooltipsEn,
        docs: docsEn,
      },
    },
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: LANGUAGE_CODES,
    defaultNS: 'common',
    ns: NAMESPACES as unknown as string[],
    interpolation: {
      escapeValue: false, // React already escapes
    },
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: 'privacy-defi-language',
      caches: ['localStorage'],
    },
    react: {
      useSuspense: false,
    },
  });

export default i18n;
export { NAMESPACES };
