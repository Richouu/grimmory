import {AppearancePreference} from '../../../../shared/model/app-state.model';

export interface StoredReaderAppearance {
  appearance?: string | null;
  isDark?: boolean | null;
}

export function resolveReaderAppearance(settings: StoredReaderAppearance): AppearancePreference | null {
  const {appearance, isDark} = settings;
  if (appearance === 'light' || appearance === 'dark' || appearance === 'system') {
    return appearance;
  }
  if (isDark != null) {
    return isDark ? 'dark' : 'light';
  }
  return null;
}
