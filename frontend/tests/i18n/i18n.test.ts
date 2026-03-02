import { describe, it, expect } from 'vitest';
import { SUPPORTED_LANGUAGES, DEFAULT_LANGUAGE, LANGUAGE_CODES } from '../../src/i18n/languages.js';

describe('i18n Configuration', () => {
  it('supports 6 languages', () => {
    expect(SUPPORTED_LANGUAGES).toHaveLength(6);
  });

  it('default language is English', () => {
    expect(DEFAULT_LANGUAGE).toBe('en');
  });

  it('language codes match supported languages', () => {
    expect(LANGUAGE_CODES).toEqual(SUPPORTED_LANGUAGES.map((l) => l.code));
  });

  it('each language has code, name, and nativeName', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      expect(lang.code).toBeTruthy();
      expect(lang.name).toBeTruthy();
      expect(lang.nativeName).toBeTruthy();
    }
  });

  it('includes all expected languages', () => {
    const codes = LANGUAGE_CODES;
    expect(codes).toContain('en');
    expect(codes).toContain('th');
    expect(codes).toContain('ko');
    expect(codes).toContain('ja');
    expect(codes).toContain('zh');
    expect(codes).toContain('vi');
  });

  it('native names are in their respective scripts', () => {
    const byCode = Object.fromEntries(SUPPORTED_LANGUAGES.map((l) => [l.code, l.nativeName]));
    expect(byCode.en).toBe('English');
    expect(byCode.th).toBe('ไทย');
    expect(byCode.ko).toBe('한국어');
    expect(byCode.ja).toBe('日本語');
    expect(byCode.zh).toBe('中文');
    expect(byCode.vi).toBe('Tiếng Việt');
  });
});
