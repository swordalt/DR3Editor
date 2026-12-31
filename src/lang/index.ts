import { useSyncExternalStore } from 'react';
import { en } from './en';
import { zh_cn } from './zh_cn';

export const LANGUAGE_OPTIONS = [
  { id: 'en', label: 'English' },
  { id: 'zh_cn', label: '简体中文' },
] as const;

export type LanguageCode = typeof LANGUAGE_OPTIONS[number]['id'];

type WidenTranslations<T> = T extends string
  ? string
  : T extends readonly (infer U)[]
    ? readonly WidenTranslations<U>[]
    : T extends object
      ? { readonly [K in keyof T]: WidenTranslations<T[K]> }
      : T;

export type Translations = WidenTranslations<typeof en>;

export const translationsByLanguage: Record<LanguageCode, Translations> = {
  en,
  zh_cn,
};

const isLanguageCode = (value: string): value is LanguageCode => (
  LANGUAGE_OPTIONS.some(option => option.id === value)
);

let activeLanguage: LanguageCode = 'en';
const languageListeners = new Set<() => void>();

export let translations: Translations = en;

export const getActiveLanguage = (): LanguageCode => activeLanguage;

export const getTranslations = (language: LanguageCode = activeLanguage): Translations => (
  translationsByLanguage[language] ?? en
);

export const setActiveLanguage = (language: LanguageCode) => {
  const nextLanguage: LanguageCode = isLanguageCode(language) ? language : 'en';
  if (nextLanguage === activeLanguage) return;
  activeLanguage = nextLanguage;
  translations = translationsByLanguage[nextLanguage];
  languageListeners.forEach(listener => listener());
};

const subscribeLanguage = (listener: () => void) => {
  languageListeners.add(listener);
  return () => {
    languageListeners.delete(listener);
  };
};

export const useTranslations = (): Translations => (
  useSyncExternalStore(subscribeLanguage, getTranslations, () => en)
);

type Primitive = string | number | boolean;

export const formatTranslation = (
  template: string,
  values: Record<string, Primitive>,
) => template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
