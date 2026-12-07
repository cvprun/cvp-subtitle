import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import {initReactI18next} from 'react-i18next';

import {subtitleI18n} from '@cvprun/subtitle';

import en from '~/i18n/locales/en.json';
import ko from '~/i18n/locales/ko.json';

/** 데모 앱의 문구 네임스페이스. 편집기의 문구는 편집기 묶음(`subtitleI18n`)이 따로 가진다. */
export const DEMO_NS = 'demo';

export const SUPPORTED_LANGUAGES = ['ko', 'en'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

// 언어 이름은 그 언어로 적는다. 지금 언어를 못 읽는 사람도 자기 언어를 찾는다.
export const LANGUAGE_LABELS: Record<(typeof SUPPORTED_LANGUAGES)[number], string> = {
  ko: '한국어',
  en: 'English',
};

i18n.on('languageChanged', language => {
  document.documentElement.lang = i18n.resolvedLanguage ?? language;
});

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    // 편집기의 문구는 편집기 묶음(`subtitleI18n`)을 그대로 등록한다(docs/guides/api.md "문구").
    resources: {
      ko: {[DEMO_NS]: ko, [subtitleI18n.ns]: subtitleI18n.resources.ko},
      en: {[DEMO_NS]: en, [subtitleI18n.ns]: subtitleI18n.resources.en},
    },
    ns: [DEMO_NS, subtitleI18n.ns],
    defaultNS: DEMO_NS,
    fallbackLng: 'en',
    supportedLngs: [...SUPPORTED_LANGUAGES],
    // 브라우저의 `ko-KR` · `en-US` 를 `ko` · `en` 으로 읽는다.
    load: 'languageOnly',
    nonExplicitSupportedLngs: true,
    interpolation: {escapeValue: false},
    // 문구가 번들 안에 있다. 첫 화면부터 번역되도록 동기로 초기화한다.
    initAsync: false,
    react: {useSuspense: false},
    detection: {order: ['localStorage', 'navigator'], caches: ['localStorage']},
  });

export {i18n};
