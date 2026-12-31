import { getTranslations } from '../lang';

export interface ChangelogEntry {
  readonly version: string;
  readonly date: string;
  readonly changes: readonly string[];
}

export const changelogEntries: readonly ChangelogEntry[] = [
  {
    get version() {
      return getTranslations().changelog.preRelease;
    },
    get date() {
      return getTranslations().changelog.placeholderDate;
    },
    get changes() {
      return [getTranslations().changelog.placeholderChange];
    },
  },
];
