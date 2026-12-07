import {useTranslation} from 'react-i18next';

/** 자막 편집기의 i18next 네임스페이스. host 가 `subtitleI18n` 으로 등록한다(docs/guides/api.md "문구"). */
export const I18N_NS = 'cvpSubtitle';

/** 자막 편집기의 문구. 키는 `subtitleEditor.…` 이고 문구는 이 편집기의 `locales/*.json` 에 있다. */
export function useSubtitleI18n() {
  const {t} = useTranslation(I18N_NS);
  return {t};
}
