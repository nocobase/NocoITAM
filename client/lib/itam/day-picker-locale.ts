import { useEffect, useState } from 'react';
import type { enUS } from 'react-day-picker/locale';

type DayPickerLocale = typeof enUS;

/**
 * The calendar's language for each language the application offers
 * (`client/locales/index.ts`, 2026-10-23): month and weekday names and the
 * first day of the week. A language with no entry reads in English, the
 * calendar's own default.
 *
 * Application change (ITAM, 2026-12-18): each loads on its own when a date
 * field first shows in that language. Imported together, all twelve came
 * with every page, in English too.
 */
const DAY_PICKER_LOCALES: Readonly<
  Record<string, () => Promise<DayPickerLocale>>
> = {
  'en-US': async () => (await import('react-day-picker/locale/en-US')).enUS,
  'zh-CN': async () => (await import('react-day-picker/locale/zh-CN')).zhCN,
  'zh-TW': async () => (await import('react-day-picker/locale/zh-TW')).zhTW,
  'ja-JP': async () => (await import('react-day-picker/locale/ja')).ja,
  'es-ES': async () => (await import('react-day-picker/locale/es')).es,
  'pt-BR': async () => (await import('react-day-picker/locale/pt-BR')).ptBR,
  'fr-FR': async () => (await import('react-day-picker/locale/fr')).fr,
  'de-DE': async () => (await import('react-day-picker/locale/de')).de,
  'vi-VN': async () => (await import('react-day-picker/locale/vi')).vi,
  'id-ID': async () => (await import('react-day-picker/locale/id')).id,
  'ko-KR': async () => (await import('react-day-picker/locale/ko')).ko,
  'ru-RU': async () => (await import('react-day-picker/locale/ru')).ru,
};

const loaded = new Map<string, DayPickerLocale>();
const loading = new Map<string, Promise<DayPickerLocale>>();

function loadDayPickerLocale(language: string): Promise<DayPickerLocale> {
  const load = DAY_PICKER_LOCALES[language];
  if (!load) return Promise.reject(new Error(`No calendar for ${language}`));
  let promise = loading.get(language);
  if (!promise) {
    promise = load().then((locale) => {
      loaded.set(language, locale);
      return locale;
    });
    // A failed download is tried again the next time a field mounts.
    promise.catch(() => loading.delete(language));
    loading.set(language, promise);
  }
  return promise;
}

/**
 * The calendar's language for `language`, once it has loaded; undefined
 * until then, and for a language with no entry, which the calendar reads in
 * English.
 */
export function useDayPickerLocale(
  language: string,
): DayPickerLocale | undefined {
  const [, setVersion] = useState(0);
  const locale = loaded.get(language);
  useEffect(() => {
    if (locale || !DAY_PICKER_LOCALES[language]) return;
    let active = true;
    loadDayPickerLocale(language).then(
      () => {
        if (active) setVersion((version) => version + 1);
      },
      () => {
        // Left in English: the calendar still works.
      },
    );
    return () => {
      active = false;
    };
  }, [language, locale]);
  return locale;
}
