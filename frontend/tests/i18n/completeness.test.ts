import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const LOCALES_DIR = path.resolve(__dirname, '../../src/locales');
const LANGUAGES = ['en', 'th', 'ko', 'ja', 'zh', 'vi'];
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
];

/** Recursively extract all leaf keys from a nested object. */
function getLeafKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...getLeafKeys(v as Record<string, unknown>, fullKey));
    } else {
      keys.push(fullKey);
    }
  }
  return keys.sort();
}

function loadJson(lang: string, ns: string): Record<string, unknown> | null {
  const filePath = path.join(LOCALES_DIR, lang, `${ns}.json`);
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}

describe('i18n Translation Completeness', () => {
  for (const ns of NAMESPACES) {
    describe(`namespace: ${ns}`, () => {
      const enJson = loadJson('en', ns);

      it('EN locale file exists and is valid JSON', () => {
        expect(enJson).not.toBeNull();
      });

      if (!enJson) return;

      const enKeys = getLeafKeys(enJson);

      for (const lang of LANGUAGES) {
        if (lang === 'en') continue;

        it(`${lang} has all EN keys`, () => {
          const langJson = loadJson(lang, ns);
          expect(langJson).not.toBeNull();
          if (!langJson) return;

          const langKeys = getLeafKeys(langJson);
          const missingKeys = enKeys.filter((k) => !langKeys.includes(k));

          expect(missingKeys).toEqual([]);
        });

        it(`${lang} has no extra keys beyond EN`, () => {
          const langJson = loadJson(lang, ns);
          if (!langJson) return;

          const langKeys = getLeafKeys(langJson);
          const extraKeys = langKeys.filter((k) => !enKeys.includes(k));

          expect(extraKeys).toEqual([]);
        });
      }
    });
  }

  it('all locale directories exist', () => {
    for (const lang of LANGUAGES) {
      const dir = path.join(LOCALES_DIR, lang);
      expect(fs.existsSync(dir)).toBe(true);
    }
  });

  it('non-EN languages have barrel re-export files', () => {
    for (const lang of LANGUAGES) {
      if (lang === 'en') continue;
      const barrelPath = path.join(LOCALES_DIR, lang, 'index.ts');
      expect(fs.existsSync(barrelPath)).toBe(true);
    }
  });

  it('total locale file count is correct', () => {
    // 11 EN JSONs + (11 JSONs + 1 barrel) × 5 languages = 71
    let count = 0;
    for (const lang of LANGUAGES) {
      const dir = path.join(LOCALES_DIR, lang);
      if (fs.existsSync(dir)) {
        count += fs.readdirSync(dir).length;
      }
    }
    expect(count).toBe(71);
  });
});
