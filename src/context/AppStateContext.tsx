import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export type ThemeMode = 'light' | 'dark';
export type ExamLang = 'en' | 'hi';

export interface FileHandoffPayload {
  files: File[];
  sourceLabel: string;
  targetSlug: string;
}

interface AppStateContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
  examLang: ExamLang;
  setExamLang: (lang: ExamLang) => void;
  queueFilesForTool: (targetSlug: string, files: File[], sourceLabel: string) => void;
  consumeFilesForTool: (slug: string) => { files: File[]; sourceLabel: string } | null;
  peekHandoffTarget: () => string | null;
}

const THEME_STORAGE_KEY = 'fm_theme_v1';
const EXAM_LANG_STORAGE_KEY = 'fm_exam_lang_v1';

const AppStateContext = createContext<AppStateContextValue | null>(null);

function detectInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  } catch {
    // Ignore storage restriction
  }
  return 'light';
}

function detectInitialExamLang(): ExamLang {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(EXAM_LANG_STORAGE_KEY);
    if (saved === 'hi' || saved === 'en') return saved;
  } catch {
    // Ignore storage restriction
  }
  return 'en';
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(detectInitialTheme);
  const [examLang, setExamLangState] = useState<ExamLang>(detectInitialExamLang);
  const handoffRef = useRef<FileHandoffPayload | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage restriction
    }
  }, [theme]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const setExamLang = useCallback((lang: ExamLang) => {
    setExamLangState(lang);
    try {
      window.localStorage.setItem(EXAM_LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage restriction
    }
  }, []);

  const queueFilesForTool = useCallback((targetSlug: string, files: File[], sourceLabel: string) => {
    handoffRef.current = {
      targetSlug,
      files: [...files],
      sourceLabel,
    };
  }, []);

  const consumeFilesForTool = useCallback((slug: string) => {
    const current = handoffRef.current;
    if (!current) return null;
    if (current.targetSlug !== slug) return null;
    handoffRef.current = null;
    return {
      files: current.files,
      sourceLabel: current.sourceLabel,
    };
  }, []);

  const peekHandoffTarget = useCallback(() => handoffRef.current?.targetSlug ?? null, []);

  return (
    <AppStateContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        examLang,
        setExamLang,
        queueFilesForTool,
        consumeFilesForTool,
        peekHandoffTarget,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used inside AppStateProvider');
  }
  return ctx;
}
