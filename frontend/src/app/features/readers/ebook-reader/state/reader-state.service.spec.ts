import {signal} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {of, firstValueFrom} from 'rxjs';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {BookService} from '../../../book/service/book.service';
import {UserService} from '../../../settings/user-management/user.service';
import {EpubCustomFontService} from '../features/fonts/custom-font.service';
import {AppThemeService} from '../../../../shared/service/app-theme.service';
import {ReaderStateService} from './reader-state.service';
import {themes} from './themes.constant';

describe('ReaderStateService', () => {
  const customFonts = [
    {id: 2, fontName: 'Fancy Serif.otf', originalFileName: 'Fancy Serif.otf', format: 'OTF', fileSize: 1024, uploadedAt: '2026-03-26T00:00:00Z'},
  ];

  const epubCustomFontService = {
    getCustomFonts: vi.fn(() => customFonts),
  };

  const bookService = {
    getBookSetting: vi.fn(),
  };

  const userService = {
    getMyself: vi.fn(),
  };

  const systemAppearance = signal<'light' | 'dark'>('dark');
  const appThemeService = {
    systemAppearance: systemAppearance.asReadonly(),
  };

  let service: ReaderStateService;

  beforeEach(() => {
    bookService.getBookSetting.mockReset();
    userService.getMyself.mockReset();
    epubCustomFontService.getCustomFonts.mockReset();
    epubCustomFontService.getCustomFonts.mockReturnValue(customFonts);
    systemAppearance.set('dark');

    TestBed.configureTestingModule({
      providers: [
        ReaderStateService,
        {provide: BookService, useValue: bookService},
        {provide: UserService, useValue: userService},
        {provide: EpubCustomFontService, useValue: epubCustomFontService},
        {provide: AppThemeService, useValue: appThemeService},
      ]
    });

    service = TestBed.inject(ReaderStateService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('loads custom fonts into the reader font list on construction and refresh', () => {
    expect(service.fonts()).toContainEqual({name: 'Fancy Serif', value: 'custom:2'});

    epubCustomFontService.getCustomFonts.mockReturnValue([
      {id: 8, fontName: 'Display Sans.woff2', originalFileName: 'Display Sans.woff2', format: 'WOFF2', fileSize: 2048, uploadedAt: '2026-03-26T00:00:00Z'},
    ]);

    service.refreshCustomFonts();

    expect(service.fonts()).toContainEqual({name: 'Display Sans', value: 'custom:8'});
    expect(service.fonts()).not.toContainEqual({name: 'Fancy Serif', value: 'custom:2'});
  });

  it('applies global reader settings from the user profile', async () => {
    userService.getMyself.mockReturnValue(of({
      userSettings: {
        perBookSetting: {epub: 'Global'},
        ebookReaderSetting: {
          fontSize: 18,
          lineHeight: 1.75,
          fontFamily: '5',
          gap: 0.75,
          hyphenate: false,
          justify: false,
          maxColumnCount: 4,
          maxInlineSize: 900,
          maxBlockSize: 1800,
          isDark: false,
          flow: 'scrolled',
          theme: 'gray',
          tapToTurnPage: false,
        }
      }
    }));
    bookService.getBookSetting.mockReturnValue(of({ebookSettings: {fontSize: 22}}));

    await firstValueFrom(service.initializeState(11, 22));

    const grayTheme = themes.find(theme => theme.name === 'gray');

    expect(bookService.getBookSetting).toHaveBeenCalledWith(11, 22);
    expect(service.state().tapToTurnPage).toBe(false);
    expect(service.state().fontSize).toBe(18);
    expect(service.state().lineHeight).toBe(1.75);
    expect(service.state().fontFamily).toBe('custom:5');
    expect(service.state().gap).toBe(0.5);
    expect(service.state().hyphenate).toBe(false);
    expect(service.state().justify).toBe(false);
    expect(service.state().maxColumnCount).toBe(4);
    expect(service.state().maxInlineSize).toBe(900);
    expect(service.state().maxBlockSize).toBe(1800);
    expect(service.state().isDark).toBe(false);
    expect(service.state().appearance).toBe('light');
    expect(service.state().flow).toBe('scrolled');
    expect(service.state().theme.name).toBe('gray');
    expect(service.state().theme.fg).toBe(grayTheme?.light.fg);
  });

  it('applies per-book settings and legacy custom font ids', async () => {
    userService.getMyself.mockReturnValue(of({
      userSettings: {
        perBookSetting: {epub: 'PerBook'},
        ebookReaderSetting: {
          fontSize: 16,
          lineHeight: 1.5,
          gap: 0.05,
          hyphenate: true,
          justify: true,
          maxColumnCount: 2,
          maxInlineSize: 720,
          maxBlockSize: 1440,
          isDark: true,
          flow: 'paginated',
          theme: 'default',
        }
      }
    }));
    bookService.getBookSetting.mockReturnValue(of({
      ebookSettings: {
        customFontId: 12,
        fontSize: 20,
        lineHeight: 2,
        gap: 0.3,
        hyphenate: false,
        justify: false,
        maxColumnCount: 3,
        maxInlineSize: 800,
        maxBlockSize: 1500,
        isDark: true,
        flow: 'paginated',
        theme: 'ember',
      }
    }));

    await firstValueFrom(service.initializeState(8, 9));

    const emberTheme = themes.find(theme => theme.name === 'ember');

    expect(service.state().fontFamily).toBe('custom:12');
    expect(service.state().fontSize).toBe(20);
    expect(service.state().lineHeight).toBe(2);
    expect(service.state().gap).toBe(0.3);
    expect(service.state().theme.name).toBe('ember');
    expect(service.state().theme.fg).toBe(emberTheme?.dark.fg);
  });

  it('resolves a system appearance from the device color scheme', async () => {
    userService.getMyself.mockReturnValue(of({
      userSettings: {
        perBookSetting: {epub: 'Global'},
        ebookReaderSetting: {
          isDark: false,
          appearance: 'system',
          theme: 'sepia',
        }
      }
    }));
    bookService.getBookSetting.mockReturnValue(of(null));
    systemAppearance.set('dark');

    await firstValueFrom(service.initializeState(3, 4));

    const sepiaTheme = themes.find(theme => theme.name === 'sepia');

    expect(service.state().appearance).toBe('system');
    expect(service.state().isDark).toBe(true);
    expect(service.state().theme.fg).toBe(sepiaTheme?.dark.fg);
  });

  it('falls back to isDark when the stored appearance is missing or unknown', async () => {
    userService.getMyself.mockReturnValue(of({
      userSettings: {
        perBookSetting: {epub: 'Individual'},
        ebookReaderSetting: {
          isDark: false,
        }
      }
    }));
    bookService.getBookSetting.mockReturnValue(of({
      ebookSettings: {
        isDark: true,
        appearance: 'sepia',
      }
    }));
    systemAppearance.set('light');

    await firstValueFrom(service.initializeState(3, 4));

    expect(service.state().appearance).toBe('dark');
    expect(service.state().isDark).toBe(true);
  });

  it.each([undefined, null, 'not-a-theme'])('opens with light colors for a system appearance on a light device when the stored theme is %s', async (theme) => {
    userService.getMyself.mockReturnValue(of({
      userSettings: {
        perBookSetting: {epub: 'Global'},
        ebookReaderSetting: {
          isDark: true,
          appearance: 'system',
          theme,
        }
      }
    }));
    bookService.getBookSetting.mockReturnValue(of(null));
    systemAppearance.set('light');

    await firstValueFrom(service.initializeState(3, 4));

    expect(service.state().appearance).toBe('system');
    expect(service.state().isDark).toBe(false);
    expect(service.state().theme.name).toBe(themes[0].name);
    expect(service.state().theme.fg).toBe(themes[0].light.fg);
    expect(service.state().theme.bg).toBe(themes[0].light.bg);
    expect(service.state().theme.link).toBe(themes[0].light.link);
  });

  it('re-resolves the theme colors when the appearance changes', () => {
    service.setThemeByName('sepia');
    const sepiaTheme = themes.find(theme => theme.name === 'sepia');

    systemAppearance.set('light');
    service.setAppearance('system');

    expect(service.state().appearance).toBe('system');
    expect(service.state().isDark).toBe(false);
    expect(service.state().theme.bg).toBe(sepiaTheme?.light.bg);

    service.toggleDarkMode();

    expect(service.state().appearance).toBe('dark');
    expect(service.state().isDark).toBe(true);
    expect(service.state().theme.bg).toBe(sepiaTheme?.dark.bg);
  });

  it('follows the device color scheme while the appearance is system', () => {
    service.setThemeByName('sepia');
    const sepiaTheme = themes.find(theme => theme.name === 'sepia');

    service.setAppearance('system');
    TestBed.tick();

    expect(service.state().isDark).toBe(true);

    systemAppearance.set('light');
    TestBed.tick();

    expect(service.state().appearance).toBe('system');
    expect(service.state().isDark).toBe(false);
    expect(service.state().theme.bg).toBe(sepiaTheme?.light.bg);

    systemAppearance.set('dark');
    TestBed.tick();

    expect(service.state().isDark).toBe(true);
    expect(service.state().theme.bg).toBe(sepiaTheme?.dark.bg);
  });

  it.each([
    {device: 'dark', appearance: 'dark', isDark: true},
    {device: 'light', appearance: 'light', isDark: false},
  ] as const)('keeps the displayed $device colors when system appearance is toggled off', ({device, appearance, isDark}) => {
    service.setThemeByName('sepia');
    const sepiaTheme = themes.find(theme => theme.name === 'sepia');
    systemAppearance.set(device);

    service.toggleSystemAppearance();
    TestBed.tick();

    expect(service.state().appearance).toBe('system');
    expect(service.state().isDark).toBe(isDark);
    const displayedBg = service.state().theme.bg;
    expect(displayedBg).toBe(sepiaTheme?.[device].bg);

    service.toggleSystemAppearance();
    TestBed.tick();

    expect(service.state().appearance).toBe(appearance);
    expect(service.state().isDark).toBe(isDark);
    expect(service.state().theme.bg).toBe(displayedBg);

    systemAppearance.set(device === 'dark' ? 'light' : 'dark');
    TestBed.tick();

    expect(service.state().appearance).toBe(appearance);
    expect(service.state().isDark).toBe(isDark);
    expect(service.state().theme.bg).toBe(displayedBg);
  });

  it('ignores device color scheme changes when the appearance is explicit', () => {
    service.setAppearance('light');
    TestBed.tick();

    systemAppearance.set('light');
    TestBed.tick();
    systemAppearance.set('dark');
    TestBed.tick();

    expect(service.state().appearance).toBe('light');
    expect(service.state().isDark).toBe(false);
  });

  it('supports the small state mutators and clamps values', () => {
    service.updateLineHeight(-10);
    service.updateMaxColumnCount(20);
    service.updateGap(1);
    service.toggleJustify();
    service.toggleHyphenate();
    service.updateFontSize(20);
    service.updateMaxInlineSize(-500);
    service.updateMaxBlockSize(2000);
    service.setThemeByName('sepia');
    service.setFontFamily('12');
    service.toggleDarkMode();
    service.setFlow('scrolled');

    expect(service.state().lineHeight).toBe(0.8);
    expect(service.state().maxColumnCount).toBe(10);
    expect(service.state().gap).toBe(0.5);
    expect(service.state().justify).toBe(false);
    expect(service.state().hyphenate).toBe(false);
    expect(service.state().fontSize).toBe(32);
    expect(service.state().maxInlineSize).toBe(400);
    expect(service.state().maxBlockSize).toBe(2400);
    expect(service.state().theme.name).toBe('sepia');
    expect(service.state().fontFamily).toBe('custom:12');
    expect(service.state().isDark).toBe(false);
    expect(service.state().flow).toBe('scrolled');
  });

  it('defaults tap-to-turn-page to enabled when the setting is absent', async () => {
    userService.getMyself.mockReturnValue(of({
      userSettings: {
        perBookSetting: {epub: 'Global'},
        ebookReaderSetting: {fontSize: 16},
      }
    }));
    bookService.getBookSetting.mockReturnValue(of({ebookSettings: {}}));

    await firstValueFrom(service.initializeState(1, 2));

    expect(service.state().tapToTurnPage).toBe(true);
  });

  it('toggles tap-to-turn-page through the mutator', () => {
    expect(service.state().tapToTurnPage).toBe(true);

    service.setTapToTurnPage(false);
    expect(service.state().tapToTurnPage).toBe(false);

    service.setTapToTurnPage(true);
    expect(service.state().tapToTurnPage).toBe(true);
  });

  it('ignores unknown theme names', () => {
    const initialTheme = service.state().theme;

    service.setThemeByName('does-not-exist');

    expect(service.state().theme).toEqual(initialTheme);
  });
});
