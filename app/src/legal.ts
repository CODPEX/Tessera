import gplText from './assets/legal/GPL-3.0.txt?raw'
import termsZh from './assets/legal/user-agreement.zh.txt?raw'
import termsEn from './assets/legal/user-agreement.en.txt?raw'
import privacyZh from './assets/legal/privacy-policy.zh.txt?raw'
import privacyEn from './assets/legal/privacy-policy.en.txt?raw'

export type OobeLanguage = 'zh' | 'en'

export const LEGAL_DOCUMENTS = {
  privacy: { zh: privacyZh, en: privacyEn },
  terms: { zh: termsZh, en: termsEn },
  gpl: { zh: gplText, en: gplText },
} as const

export const LEGAL_REVISION = {
  zh: '修订日期：2026 年 12 月 27 日',
  en: 'Last revised: December 27, 2026',
} as const
