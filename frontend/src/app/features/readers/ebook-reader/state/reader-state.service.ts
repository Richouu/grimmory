import {effect, inject, Service, signal, untracked} from '@angular/core';
import {forkJoin, Observable} from 'rxjs';
import {map, tap} from 'rxjs/operators';
import {Theme, themes} from './themes.constant';
import {BookService} from '../../../book/service/book.service';
import {UserService} from '../../../settings/user-management/user.service';
import {EpubCustomFontService} from '../features/fonts/custom-font.service';
import {AppThemeService} from '../../../../shared/service/app-theme.service';
import {AppearancePreference} from '../../../../shared/model/app-state.model';
import {resolveReaderAppearance} from './reader-appearance';

export interface ReaderState {
  lineHeight: number;
  justify: boolean;
  hyphenate: boolean;
  maxColumnCount: number;
  gap: number;
  fontSize: number;
  theme: Theme;
  maxInlineSize: number;
  maxBlockSize: number;
  fontFamily: string | null;
  isDark: boolean;
  appearance: AppearancePreference;
  flow: 'paginated' | 'scrolled';
  tapToTurnPage: boolean;
}

interface LegacyViewerSetting {
  customFontId?: string | number | null;
}

@Service()
export class ReaderStateService {
  private readonly bookService = inject(BookService);
  private readonly userService = inject(UserService);
  private readonly epubCustomFontService = inject(EpubCustomFontService);
  private readonly appThemeService = inject(AppThemeService);

  private readonly BASE_FONTS = [
    {name: 'Publisher\'s', value: null},
    {name: 'Serif', value: 'serif'},
    {name: 'Sans-Serif', value: 'sans-serif'},
    {name: 'Monospace', value: 'monospace'},
    {name: 'Cursive', value: 'cursive'},
  ];

  private readonly defaultState: ReaderState = {
    lineHeight: 1.5,
    justify: true,
    hyphenate: true,
    maxColumnCount: 2,
    gap: 0.05,
    fontSize: 16,
    theme: {
      ...themes[0],
      fg: themes[0].dark.fg,
      bg: themes[0].dark.bg,
      link: themes[0].dark.link,
    },
    maxInlineSize: 720,
    maxBlockSize: 1440,
    fontFamily: null,
    isDark: true,
    appearance: 'dark',
    flow: 'paginated',
    tapToTurnPage: true,
  };

  private readonly _state = signal<ReaderState>(this.defaultState);
  readonly state = this._state.asReadonly();

  readonly themes = themes;
  private readonly _fonts = signal<{ name: string; value: string | null }[]>(this.BASE_FONTS);
  readonly fonts = this._fonts.asReadonly();

  constructor() {
    this.loadCustomFontsIntoList();

    effect(() => {
      this.appThemeService.systemAppearance();
      untracked(() => {
        if (this._state().appearance === 'system') {
          this.setAppearance('system');
        }
      });
    });
  }

  private loadCustomFontsIntoList(): void {
    const customFonts = this.epubCustomFontService.getCustomFonts();
    const customFontOptions = customFonts.map(font => ({
      name: font.fontName.replace(/\.(ttf|otf|woff|woff2)$/i, ''),
      value: `custom:${font.id}`
    }));

    const updatedFonts = [
      ...this._fonts(),
      ...customFontOptions
    ];

    this._fonts.set(updatedFonts);
  }

  refreshCustomFonts(): void {
    this._fonts.set([...this.BASE_FONTS]);
    this.loadCustomFontsIntoList();
  }

  initializeState(bookId: number, bookFileId: number): Observable<void> {
    return forkJoin([
      this.userService.getMyself(),
      this.bookService.getBookSetting(bookId, bookFileId)
    ]).pipe(
      tap(([myself, bookSetting]) => {
        const settingScope = myself.userSettings.perBookSetting.epub;
        const globalSettings = myself.userSettings.ebookReaderSetting;
        const individualSetting = bookSetting?.ebookSettings;
        const settings = settingScope === 'Global' ? globalSettings : (individualSetting ?? globalSettings);
        const newState: Partial<ReaderState> = {};
        if (settings.fontSize != null) newState.fontSize = settings.fontSize;
        if (settings.lineHeight != null) newState.lineHeight = settings.lineHeight;

        if (settings.fontFamily != null) {
          if (settings.fontFamily.startsWith('custom:')) {
            newState.fontFamily = settings.fontFamily;
          } else {
            const numericId = parseInt(settings.fontFamily, 10);
            if (!isNaN(numericId) && numericId.toString() === settings.fontFamily) {
              newState.fontFamily = `custom:${numericId}`;
            } else {
              newState.fontFamily = settings.fontFamily;
            }
          }
        } else {
          const legacySettings = settings as LegacyViewerSetting;
          if (legacySettings.customFontId != null) {
            newState.fontFamily = `custom:${legacySettings.customFontId}`;
          }
        }

        if (settings.gap != null) newState.gap = Math.min(settings.gap, 0.5);
        if (settings.hyphenate != null) newState.hyphenate = settings.hyphenate;
        if (settings.justify != null) newState.justify = settings.justify;
        if (settings.maxColumnCount != null) newState.maxColumnCount = settings.maxColumnCount;
        if (settings.maxInlineSize != null) newState.maxInlineSize = settings.maxInlineSize;
        if (settings.maxBlockSize != null) newState.maxBlockSize = settings.maxBlockSize;
        const appearance = resolveReaderAppearance(settings) ?? this._state().appearance;
        newState.appearance = appearance;
        newState.isDark = this.resolveIsDark(appearance);
       newState.tapToTurnPage = globalSettings.tapToTurnPage ?? true;
        if (settings.flow) newState.flow = settings.flow;
        const theme = this.themes.find(t => t.name === settings.theme) ?? this.themes[0];
        newState.theme = this.resolveTheme(theme, newState.isDark);
        this.updateState(newState);
      }),
      map(() => void 0)
    );
  }

  updateLineHeight(delta: number): void {
    const current = this._state().lineHeight;
    const newValue = Math.max(0.8, Math.min(3, current + delta));
    this.updateState({lineHeight: newValue});
  }

  updateMaxColumnCount(delta: number): void {
    const current = this._state().maxColumnCount;
    const newValue = Math.max(1, Math.min(10, current + delta));
    this.updateState({maxColumnCount: newValue});
  }

  updateGap(delta: number): void {
    const current = this._state().gap;
    const newValue = Math.max(0, Math.min(0.5, current + delta));
    this.updateState({gap: newValue});
  }

  toggleJustify(): void {
    this.updateState({justify: !this._state().justify});
  }

  toggleHyphenate(): void {
    this.updateState({hyphenate: !this._state().hyphenate});
  }

  updateFontSize(delta: number): void {
    const newFontSize = Math.max(10, Math.min(32, this._state().fontSize + delta));
    this.updateState({fontSize: newFontSize});
  }

  setTheme(theme: Theme): void {
    this.updateState({theme});
  }

  setFontFamily(font: string | null): void {
    if (font === null) {
      this.updateState({fontFamily: null});
    } else if (!font.includes(':') && !isNaN(parseInt(font, 10)) && parseInt(font, 10).toString() === font) {
      this.updateState({fontFamily: `custom:${font}`});
    } else {
      this.updateState({fontFamily: font});
    }
  }

  updateMaxInlineSize(delta: number): void {
    const newValue = Math.max(400, Math.min(1600, this._state().maxInlineSize + delta));
    this.updateState({maxInlineSize: newValue});
  }

  updateMaxBlockSize(delta: number): void {
    const newValue = Math.max(600, Math.min(2400, this._state().maxBlockSize + delta));
    this.updateState({maxBlockSize: newValue});
  }

  setAppearance(appearance: AppearancePreference): void {
    const isDark = this.resolveIsDark(appearance);
    this.updateState({theme: this.resolveTheme(this._state().theme, isDark), isDark, appearance});
  }

  toggleDarkMode() {
    this.setAppearance(this._state().isDark ? 'light' : 'dark');
  }

  toggleSystemAppearance(): void {
    const {appearance, isDark} = this._state();
    if (appearance === 'system') {
      this.setAppearance(isDark ? 'dark' : 'light');
    } else {
      this.setAppearance('system');
    }
  }

  private resolveTheme(theme: Theme, isDark: boolean): Theme {
    const colors = isDark ? theme.dark : theme.light;
    return {...theme, fg: colors.fg, bg: colors.bg, link: colors.link};
  }

  private resolveIsDark(appearance: AppearancePreference): boolean {
    if (appearance === 'system') {
      return this.appThemeService.systemAppearance() === 'dark';
    }
    return appearance === 'dark';
  }

  setThemeByName(themeName: string) {
    const theme = this.themes.find(t => t.name === themeName);
    if (theme) {
      this.setTheme(this.resolveTheme(theme, this._state().isDark));
    }
  }

  setFlow(flow: 'paginated' | 'scrolled'): void {
    this.updateState({flow});
  }

  setTapToTurnPage(enabled: boolean): void {
    this.updateState({tapToTurnPage: enabled});
  }

  private updateState(partial: Partial<ReaderState>): void {
    this._state.update(current => ({...current, ...partial}));
  }
}
