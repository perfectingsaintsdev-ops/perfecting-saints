import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { ChakraProvider, Box, Text, extendTheme } from '@chakra-ui/react';
import { useTheme } from './hooks/useTheme';
import { useTTS } from './hooks/useTTS';
import { useReadingProgress } from './hooks/useReadingProgress';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useFont } from './hooks/useFont';
import { useFavorites } from './hooks/useFavorites';
import { useBookmarks } from './hooks/useBookmarks';
import { useReadingGoal } from './hooks/useReadingGoal';
import { useJournal } from './hooks/useJournal';
import { useHighlights } from './hooks/useHighlights';
import { useBibleStorage } from './hooks/useBibleData';
import { useVerseOfTheDay } from './hooks/useVerseOfTheDay';
import { useNotifications } from './hooks/useNotifications';
import { BibleBook, ChapterContent, SearchResult, FavoriteVerse, Bookmark, JournalEntry, VerseReference, Highlight, VerseOfTheDay as VerseOfTheDayType } from './types';
import Header from './components/Header';
import Reader from './components/Reader';
import Navigator from './components/Navigator';
import SettingsModal from './components/SettingsModal';
import TTSControls from './components/TTSControls';
import SearchModal from './components/SearchModal';
import CustomToast from './components/Toast';
import ProfileModal from './components/ProfileModal';
import VersePickerModal from './components/VersePickerModal';
import JournalEditorModal from './components/JournalEditorModal';
import SkeletonLoader from './components/SkeletonLoader';
import PlansModal from './components/PlansModal';
import CrossRefsModal from './components/CrossRefsModal';
import CompareModal from './components/CompareModal';
import { useReadingPlan } from './hooks/useReadingPlan';
import { formatReading } from './utils/plans';
import { useStudy } from './hooks/useStudy';
import { useReadingPrefs } from './hooks/useReadingPrefs';
import StudyModal, { StudyTab, NoteDraft } from './components/StudyModal';
import ShareCardModal from './components/ShareCardModal';
import { printChapter } from './utils/printChapter';
import StrongsModal from './components/StrongsModal';
import WordStudyModal from './components/WordStudyModal';
import CommentaryModal from './components/CommentaryModal';
import { exportChapterWav } from './utils/audioExport';
import { PlayerMode } from './components/TTSControls';
import { piperEngine, DEFAULT_VOICE } from './utils/piperEngine';
import LibraryModal from './components/LibraryModal';
import { speechLang } from './utils/library';
import AppLoader from './components/AppLoader';
import { importUserData } from './utils/userData';
import { embedParams, parseRef, osisRef, postToHost } from './utils/embed';
import { availableThemes } from './themes';


// Create theme outside the component
const theme = extendTheme({
  config: {
    initialColorMode: 'light',
    useSystemColorMode: false,
  },
  styles: {
    global: {
      body: {
        bg: 'var(--bg-color)',
        color: 'var(--text-color)',
      },
    },
  },
});

function MainApp() {
  const [themeState, setThemeState] = useTheme(); // Renamed to avoid conflict
  const [canInstallPWA, promptToInstallPWA] = usePWAInstall();
  const [font, setFont, fontSize, setFontSize] = useFont();

  // Embed mode: opened inside the church app iframe (/bible/?embed=1&ref=PSA.23&version=kjv&theme=dark).
  const embed = useMemo(() => embedParams(), []);
  const [selectedVersionId, setSelectedVersionId] = useState<string>(() => {
    return embed.version || localStorage.getItem('bible-reader-version') || 'kjv';
  });
  useEffect(() => {
    if (!embed.theme) return;
    const t = availableThemes.find(x => x.id === (embed.theme === 'dark' ? 'dark-paper' : 'light-paper'));
    if (t) setThemeState(t);
  }, []);
  const [currentBook, setCurrentBook] = useState<BibleBook | null>(null);
  const [currentChapter, setCurrentChapter] = useState<number>(1);

  const bibleStorage = useBibleStorage(selectedVersionId, currentBook?.name);
  const {
    isInitialized,
    availableVersions,
    books,
    currentBookContent,
    loading,
    error,
    storageStatus,
    downloadVersion,
    removeVersion,
    installLibraryVersion,
    getBookContent
  } = bibleStorage;

  const [isNavOpen, setIsNavOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [isProfileOpen, setIsProfileOpen] = useState<boolean>(false);
  const [isVersePickerOpen, setIsVersePickerOpen] = useState<boolean>(false);
  const [versePickerMode, setVersePickerMode] = useState<'navigate' | 'journal'>('navigate');

  const [selectedVoice, setSelectedVoice] = useState<string | undefined>(undefined);
  const [toastMessage, setToastMessage] = useState<string>('');
  const [highlightVerse, setHighlightVerse] = useState<number | null>(null);
  const mainContentRef = useRef<HTMLDivElement>(null);

  const { stats, markVerseAsRead, markChapterAsRead, getChapterProgress } = useReadingProgress();
  const { favorites, addFavorite, removeFavorite, isFavorite } = useFavorites();
  const { bookmarks, addBookmark, removeBookmark, isBookmarked } = useBookmarks();
  const { highlights, addHighlight, removeHighlight, getHighlightColor } = useHighlights();
  const { readingGoal, setReadingGoal, goalProgress } = useReadingGoal(stats);
  const { journalEntries, addJournalEntry, updateJournalEntry, removeJournalEntry } = useJournal();
  const { settings: notificationSettings, updateSettings: updateNotificationSettings, requestPermission: requestNotificationPermission } = useNotifications();

  const plan = useReadingPlan();
  const [playerMode, setPlayerModeState] = useState<PlayerMode>(() => { try { const m = localStorage.getItem('bible-reader-player-mode'); return m === 'full' || m === 'hidden' ? m : 'mini'; } catch { return 'mini'; } });
  const setPlayerMode = useCallback((m: PlayerMode) => { setPlayerModeState(m); try { localStorage.setItem('bible-reader-player-mode', m); } catch { /* ignore */ } }, []);
  useEffect(() => { document.documentElement.style.setProperty('--player-offset', playerMode === 'full' ? '300px' : playerMode === 'mini' ? '78px' : '20px'); }, [playerMode]);
  const [strongsNums, setStrongsNums] = useState<string[] | null>(null);
  const [wordStudy, setWordStudy] = useState<{ book: string; chapter: number; verse: number } | null>(null);
  const [commentary, setCommentary] = useState<{ open: boolean; verse: number | null }>({ open: false, verse: null });
  const study = useStudy();
  const [recentPlaces, setRecentPlaces] = useState<{ book: string; chapter: number }[]>(() => { try { return JSON.parse(localStorage.getItem('bible-reader-recent') || '[]'); } catch { return []; } });
  const [readingPrefs, updateReadingPrefs] = useReadingPrefs();
  const [studyOpen, setStudyOpen] = useState(false);
  const [studyTab, setStudyTab] = useState<StudyTab>('notes');
  const [noteDraft, setNoteDraft] = useState<NoteDraft | null>(null);
  const [imageCard, setImageCard] = useState<{ book: string; chapter: number; verse: number; text: string; versionName: string } | null>(null);
  const [audioExport, setAudioExport] = useState<{ progress: number; cancel: { cancelled: boolean } } | null>(null);
  const listenQueueRef = useRef<{ book: string; chapter: number }[]>([]);
  const [isPlansOpen, setIsPlansOpen] = useState(false);
  const [crossRefTarget, setCrossRefTarget] = useState<{ book: string; chapter: number; verse: number; text: string } | null>(null);
  const [compare, setCompare] = useState<{ open: boolean; verse: number | null }>({ open: false, verse: null });
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);
  const [isJournalEditorOpen, setIsJournalEditorOpen] = useState(false);
  const [activeJournalEntry, setActiveJournalEntry] = useState<JournalEntry | null>(null);

  const { verseOfTheDay, loading: vodLoading } = useVerseOfTheDay(books, selectedVersionId, getBookContent);

  const [currentBookName, setCurrentBookName] = useState<string>('');
  const [currentChapterNumber, setCurrentChapterNumber] = useState<number>(1);
  const [lastReadVerse, setLastReadVerse] = useState<number>(1);

  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    if (isInitialized) {
      document.body.classList.add('app-loaded');
      const loader = document.getElementById('initial-loader');
      if (loader) {
        setTimeout(() => { if (loader.parentNode) loader.parentNode.removeChild(loader); }, 600);
      }
    }
  }, [isInitialized]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  const handleShareApp = useCallback(async () => {
    if (embed.on) {
      postToHost({ type: 'bible:share', ref: currentBook ? osisRef(currentBook.name, currentChapter) : '', text: currentBook ? `${currentBook.name} ${currentChapter} - Perfecting Centre Church` : 'Bible - Perfecting Centre Church' });
      return;
    }
    const shareData = {
      title: 'Bible Reader',
      text: 'Read the Bible offline with this beautiful app.',
      url: window.location.href,
    };
    if (navigator.share) {
      try { await navigator.share(shareData); } catch (e) { console.log(e); }
    } else {
      navigator.clipboard.writeText(shareData.url);
      showToast('Link copied!');
    }
  }, [showToast, embed.on, currentBook, currentChapter]);

  const handleShareVerseOfTheDay = useCallback(async (verse: VerseOfTheDayType) => {
    const shareText = `${verse.reference} - "${verse.text}"`;
    if (navigator.share) {
      try { await navigator.share({ title: verse.reference, text: shareText }); } catch (e) { console.log(e); }
    } else {
      navigator.clipboard.writeText(shareText);
      showToast('Verse copied!');
    }
  }, [showToast]);

  useEffect(() => {
    const savedVoice = localStorage.getItem('bible-reader-voice');
    if (savedVoice) setSelectedVoice(savedVoice);
  }, []);

  const chapterContent: ChapterContent | null = useMemo(() => {
    if (!currentBook || !currentBookContent) return null;
    const chapterData = currentBookContent.chapters.find(c => c.chapter === currentChapter);
    return chapterData ? { book: currentBook.name, chapter: currentChapter, verses: chapterData.verses } : null;
  }, [currentBookContent, currentBook, currentChapter]);

  const handleGamificationEvents = (result: { leveledUp: boolean, newBadges: string[] }) => {
    if (result.leveledUp) {
      showToast("Level Up!");
    }
    if (result.newBadges.length > 0) {
      setTimeout(() => showToast("New Badge Unlocked!"), 2500);
    }
  };

  const handleVerseSpoken = useCallback((verseNumber: number) => {
    setLastReadVerse(verseNumber);
    if (currentBook && chapterContent) {
      const res = markVerseAsRead(selectedVersionId, currentBook.name, currentChapter, verseNumber, chapterContent.verses.length);
      handleGamificationEvents(res);
    }
  }, [currentBook, chapterContent, selectedVersionId, markVerseAsRead, currentChapter, showToast]);

  const handleMarkChapterAsRead = useCallback(() => {
    if (currentBook && chapterContent) {
      const res = markChapterAsRead(selectedVersionId, currentBook.name, currentChapter, chapterContent.verses.length);
      handleGamificationEvents(res);
      plan.markChapterRead(currentBook.name, currentChapter);
      if (embed.on) postToHost({ type: 'bible:progress', plan: plan.plan?.id || 'reader', day: Math.max(plan.today, 1), done: true, ref: osisRef(currentBook.name, currentChapter) });
    }
  }, [currentBook, chapterContent, selectedVersionId, markChapterAsRead, currentChapter, plan.markChapterRead, plan.plan, plan.today, embed.on]);

  const autoPlayRef = useRef(false);
  const navigateChapterRef = useRef<((d: 'next' | 'prev') => void) | null>(null);
  const navigateToVerseRef = useRef<((b: string, c: number, v: number) => void) | null>(null);
  const {
    isSpeaking, isPaused, currentlySpeakingVerse, play, pause, stop, nextVerse, previousVerse,
    availableVoices, togglePiP, isPiPSupported, settings, updateSetting, applyPreset,
    speakLocation, neuralState, neuralRtf, isBuffering, sleepMinutes, setSleepMinutes, downloadNeuralVoice, removeNeuralVoice
  } = useTTS(chapterContent, selectedVoice, handleVerseSpoken, () => {
    if (currentBook) plan.markChapterRead(currentBook.name, currentChapter);
    const next = listenQueueRef.current.shift();
    if (next) { autoPlayRef.current = true; navigateToVerseRef.current?.(next.book, next.chapter, 1); return; }
    autoPlayRef.current = true; navigateChapterRef.current?.('next');
  }, speechLang(availableVersions.find(v => v.id === selectedVersionId)?.language));

  const handleVoiceChange = useCallback((voiceName: string) => {
    setSelectedVoice(voiceName);
    localStorage.setItem('bible-reader-voice', voiceName);
  }, []);

  useEffect(() => {
    if (isInitialized && books.length > 0) {
      if (currentBook) {
        const matchingBook = books.find(b => b.name === currentBook.name);
        if (matchingBook && matchingBook !== currentBook) {
          setCurrentBook(matchingBook);
          if (lastReadVerse > 1) {
            setHighlightVerse(lastReadVerse);
          }
        }
      } else {
        const savedPosition = localStorage.getItem(`bible-reader-position-${selectedVersionId}`);
        if (savedPosition) {
          try {
            const { bookName, chapter } = JSON.parse(savedPosition);
            const book = books.find(b => b.name === bookName);
            if (book) {
              setCurrentBook(book);
              setCurrentChapter(chapter);
              return;
            }
          } catch (e) { console.error(e); }
        }
        setCurrentBook(books.find(b => b.name === 'Genesis') || books[0]);
        setCurrentChapter(1);
      }
    }
  }, [isInitialized, books, currentBook, selectedVersionId, lastReadVerse]);

  useEffect(() => {
    if (currentBook) {
      localStorage.setItem(`bible-reader-position-${selectedVersionId}`, JSON.stringify({ bookName: currentBook.name, chapter: currentChapter }));
      setCurrentBookName(currentBook.name);
      setCurrentChapterNumber(currentChapter);
    }
  }, [currentBook, currentChapter, selectedVersionId]);

  const navigateToVerse = useCallback((bookName: string, chapter: number, verse: number) => {
    stop();
    const book = books.find(b => b.name === bookName);
    if (book) {
      setCurrentBook(book);
      setCurrentChapter(chapter);
      setHighlightVerse(verse);
      setLastReadVerse(verse);
      setTimeout(() => mainContentRef.current?.scrollTo({ top: 0, behavior: 'smooth' }), 100);
    }
  }, [books, stop]);

  useEffect(() => {
    if (!currentBook) return;
    setRecentPlaces(prev => {
      const next = [{ book: currentBook.name, chapter: currentChapter }, ...prev.filter(r => !(r.book === currentBook.name && r.chapter === currentChapter))].slice(0, 8);
      try { localStorage.setItem('bible-reader-recent', JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, [currentBook, currentChapter]);

  // Embed mode: open the deep-linked passage once books load, mirror the chapter to the host, and accept goto/theme messages.
  const didEmbedRef = useRef(false);
  useEffect(() => {
    if (!isInitialized || !books.length || !embed.ref || didEmbedRef.current) return;
    didEmbedRef.current = true;
    const parsed = parseRef(embed.ref, books);
    const book = parsed ? books.find(b => b.name === parsed.book) : undefined;
    if (parsed && book) {
      setCurrentBook(book);
      setCurrentChapter(Math.min(Math.max(parsed.chapter, 1), book.chapters));
      setHighlightVerse(parsed.verse > 1 ? parsed.verse : null);
      setLastReadVerse(parsed.verse || 1);
      if (parsed.verse > 1) setTimeout(() => mainContentRef.current?.scrollTo({ top: 0, behavior: 'smooth' }), 200);
    }
  }, [isInitialized, books, embed.ref]);

  useEffect(() => {
    if (!embed.on || !currentBook) return;
    postToHost({ type: 'bible:chapter', ref: osisRef(currentBook.name, currentChapter, lastReadVerse) });
  }, [embed.on, currentBook, currentChapter, lastReadVerse]);

  useEffect(() => {
    if (!embed.on) return;
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = (e.data || {}) as { type?: string; ref?: string; version?: string; theme?: string };
      if (d.type === 'bible:goto') {
        if (d.version) { setSelectedVersionId(String(d.version)); localStorage.setItem('bible-reader-version', String(d.version)); }
        const parsed = d.ref ? parseRef(d.ref, books) : null;
        if (parsed) navigateToVerse(parsed.book, parsed.chapter, parsed.verse || 1);
      } else if (d.type === 'bible:theme') {
        const t = availableThemes.find(x => x.id === (d.theme === 'dark' ? 'dark-paper' : 'light-paper'));
        if (t) setThemeState(t);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [embed.on, books, navigateToVerse]);

  const versionLabel = availableVersions.find(v => v.id === selectedVersionId)?.name || selectedVersionId;

  const handleAddNote = useCallback((v: { verse: number; text: string }) => {
    if (!chapterContent) return;
    setNoteDraft({ book: chapterContent.book, chapter: chapterContent.chapter, verse: v.verse, versionId: selectedVersionId, verseText: v.text });
    setStudyTab('notes'); setStudyOpen(true);
  }, [chapterContent, selectedVersionId]);

  const handleMemorize = useCallback((v: { verse: number; text: string }) => {
    if (!chapterContent) return;
    const added = study.addCard({ book: chapterContent.book, chapter: chapterContent.chapter, verse: v.verse, versionId: selectedVersionId, text: v.text });
    showToast(added ? 'Added to your memory deck' : 'Already in your memory deck');
  }, [chapterContent, selectedVersionId, study.addCard, showToast]);

  const handlePrint = useCallback(() => {
    if (chapterContent) printChapter(chapterContent.book, chapterContent.chapter, versionLabel, chapterContent.verses);
  }, [chapterContent, versionLabel]);

  const handleExportAudio = useCallback(async () => {
    if (!chapterContent) return;
    if (!piperEngine.hasAnyVoice()) { showToast('Download the natural voice first (Settings → Audio)'); setIsSettingsOpen(true); return; }
    const cancel = { cancelled: false };
    setAudioExport({ progress: 0, cancel });
    try {
      const s = settings;
      const blob = await exportChapterWav(chapterContent.book, chapterContent.chapter, chapterContent.verses,
        { synth: (it) => {
            const key = s.neuralVoice && piperEngine.isInstalled(s.neuralVoice) ? s.neuralVoice : (piperEngine.installed()[0] || DEFAULT_VOICE);
            const christ = s.christVoice && piperEngine.isInstalled(s.christVoice) ? s.christVoice : undefined;
            return piperEngine.generate(it.type === 'holy_quote' && christ ? christ : key, it.text, it.type === 'holy_quote' ? Math.max(0.6, s.rate * 0.93) : s.rate);
          }, punctuationScale: s.punctuationScale, verseDelay: s.verseDelay },
        (p) => setAudioExport(prev => prev && { ...prev, progress: p }), cancel);
      const link = document.createElement('a'); link.href = URL.createObjectURL(blob);
      link.download = `${chapterContent.book}-${chapterContent.chapter}.wav`.replace(/\s+/g, '');
      link.click(); URL.revokeObjectURL(link.href);
      showToast('Audio saved');
    } catch (e: any) { if (e?.message !== 'cancelled') showToast('Could not create audio'); }
    finally { setAudioExport(null); }
  }, [chapterContent, settings, showToast]);

  const handleListenToPlan = useCallback((chapters: { book: string; chapter: number }[]) => {
    if (!chapters.length) return;
    const [first, ...rest] = chapters;
    listenQueueRef.current = rest;
    autoPlayRef.current = true;
    navigateToVerse(first.book, first.chapter, 1);
    setIsPlansOpen(false);
  }, [navigateToVerse]);

  const handleSelectChapter = useCallback((book: BibleBook, chapter: number) => {
    navigateToVerse(book.name, chapter, 1);
    setIsNavOpen(false);
  }, [navigateToVerse]);

  const handleReaderChapterSelect = useCallback((chapter: number) => {
    if (currentBook) navigateToVerse(currentBook.name, chapter, 1);
  }, [currentBook, navigateToVerse]);

  const handleVerseSelect = useCallback((verseNumber: number) => {
    setLastReadVerse(verseNumber);
    play(verseNumber);
  }, [play]);

  const handleSearchResultSelect = useCallback((result: SearchResult) => {
    setIsSearchOpen(false);
    if (result.versionId !== selectedVersionId) setSelectedVersionId(result.versionId);
    navigateToVerse(result.book, result.chapter, result.verse);
  }, [navigateToVerse, selectedVersionId]);

  const handleFavoriteNavigate = useCallback((fav: FavoriteVerse) => {
    setIsProfileOpen(false);
    if (fav.versionId !== selectedVersionId) setSelectedVersionId(fav.versionId);
    navigateToVerse(fav.book, fav.chapter, fav.verse);
  }, [navigateToVerse, selectedVersionId]);

  const handleBookmarkNavigate = useCallback((bookmark: Bookmark) => {
    setIsProfileOpen(false);
    if (bookmark.versionId !== selectedVersionId) setSelectedVersionId(bookmark.versionId);
    navigateToVerse(bookmark.book, bookmark.chapter, bookmark.verse || 1);
  }, [navigateToVerse, selectedVersionId]);

  const handleHighlightNavigate = useCallback((highlight: Highlight) => {
    setIsProfileOpen(false);
    if (highlight.versionId !== selectedVersionId) setSelectedVersionId(highlight.versionId);
    navigateToVerse(highlight.book, highlight.chapter, highlight.verse);
  }, [navigateToVerse, selectedVersionId]);

  const navigateChapter = useCallback((direction: 'next' | 'prev') => {
    if (!currentBook || !books.length) return;
    stop();
    if (direction === 'next') {
      if (currentChapter < currentBook.chapters) {
        setCurrentChapter(c => c + 1);
      } else {
        const idx = books.findIndex(b => b.name === currentBook.name);
        if (idx < books.length - 1) {
          setCurrentBook(books[idx + 1]);
          setCurrentChapter(1);
        }
      }
    } else {
      if (currentChapter > 1) {
        setCurrentChapter(c => c - 1);
      } else {
        const idx = books.findIndex(b => b.name === currentBook.name);
        if (idx > 0) {
          const prevBook = books[idx - 1];
          setCurrentBook(prevBook);
          setCurrentChapter(prevBook.chapters);
        }
      }
    }
    setHighlightVerse(null);
    setLastReadVerse(1);
    mainContentRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [books, currentBook, currentChapter, stop]);

  navigateChapterRef.current = navigateChapter;
  navigateToVerseRef.current = navigateToVerse;

  // Continue reading aloud into the next chapter once its text is loaded.
  useEffect(() => {
    if (autoPlayRef.current && chapterContent && currentBook && chapterContent.book === currentBook.name && chapterContent.chapter === currentChapter) {
      autoPlayRef.current = false;
      speakLocation(currentBook.name, currentChapter);
    }
  }, [chapterContent, currentBook, currentChapter, speakLocation]);

  const handleImportData = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      importUserData(text);
      showToast("Data imported! Reloading...");
      setTimeout(() => window.location.reload(), 2000);
    } catch (e) { showToast("Import failed."); }
  }, [showToast]);

  const openVersePicker = useCallback((mode: 'navigate' | 'journal') => {
    setVersePickerMode(mode);
    setIsVersePickerOpen(true);
  }, []);

  const handleVersePickerNavigate = useCallback(async (book: string, chapter: number, verse: number) => {
    setIsVersePickerOpen(false);
    if (versePickerMode === 'navigate') {
      navigateToVerse(book, chapter, verse);
      return;
    }
    if (versePickerMode === 'journal' && activeJournalEntry) {
      const bookContentData = await getBookContent(book);
      const verseText = bookContentData?.chapters?.find(c => c.chapter === chapter)?.verses?.find(v => v.verse === verse)?.text || '';
      const newRef: VerseReference = { versionId: selectedVersionId, book, chapter, verse };
      const updatedEntry: JournalEntry = {
        ...activeJournalEntry,
        references: [...activeJournalEntry.references, newRef],
        title: activeJournalEntry.title || `${book} ${chapter}:${verse}`,
        content: activeJournalEntry.content || (verseText ? `> ${verseText}\n\n` : ''),
      };
      setActiveJournalEntry(updatedEntry);
      setIsJournalEditorOpen(true);
    }
  }, [versePickerMode, activeJournalEntry, selectedVersionId, navigateToVerse, getBookContent]);

  const handleOpenJournalEntry = useCallback((entry: JournalEntry | null) => {
    setActiveJournalEntry(entry || {
      id: 'new', title: '', content: '', references: [],
      createdAt: Date.now(), updatedAt: Date.now(),
    });
    setIsJournalEditorOpen(true);
  }, []);

  const handleStartJournalFromVerse = useCallback((verseRef: VerseReference, verseText: string) => {
    const now = Date.now();
    setActiveJournalEntry({
      id: 'new',
      title: `${verseRef.book} ${verseRef.chapter}:${verseRef.verse}`,
      content: `> ${verseText}\n\n`,
      references: [verseRef],
      createdAt: now, updatedAt: now
    });
    setIsJournalEditorOpen(true);
  }, []);

  const handleSaveJournalEntry = useCallback((entry: JournalEntry) => {
    entry.id === 'new' ? addJournalEntry(entry) : updateJournalEntry(entry);
    if (embed.on && entry.content?.trim()) {
      const r = entry.references?.[0];
      postToHost({ type: 'bible:note', ref: r ? osisRef(r.book, r.chapter, r.verse) : '', text: entry.content.trim().slice(0, 4000) });
    }
    setActiveJournalEntry(null);
  }, [addJournalEntry, updateJournalEntry, embed.on]);

  const handleVersionChange = (versionId: string) => {
    stop();
    setSelectedVersionId(versionId);
    localStorage.setItem('bible-reader-version', versionId);
  };

  const handleRemoveVersion = async (versionId: string) => {
    await removeVersion(versionId);
    if (selectedVersionId === versionId) {
      const installed = availableVersions.filter(v => storageStatus.versions[v.id]?.processed && v.id !== versionId);
      handleVersionChange(installed[0]?.id || availableVersions[0]?.id);
    }
  };

  // Also modify your main render condition:
  if (!isInitialized) {
    // Check if we're offline and have no data
    if (!isOnline && storageStatus.progress === 0) {
      return (
        <Box position="fixed" inset={0} display="flex" flexDirection="column" justifyContent="center" alignItems="center" bg="var(--bg-color)" p={4}>
          <Box textAlign="center" maxW="400px">
            <h2 style={{ marginBottom: '1rem', color: 'var(--accent-color)' }}>Offline Mode</h2>
            <p style={{ marginBottom: '1rem', color: 'var(--text-color-muted)' }}>
              You're offline and no Bible data is cached. Please go online to download Bible versions first.
            </p>
            <button
              onClick={() => window.location.reload()}
              style={{
                background: 'var(--accent-color)',
                color: 'white',
                border: 'none',
                padding: '0.5rem 1rem',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            >
              Retry
            </button>
          </Box>
        </Box>
      );
    }
    return <AppLoader progress={storageStatus.progress} message={storageStatus.message} logs={storageStatus.logs} />;
  }

  return (
    <Box position="fixed" inset={0} display="flex" flexDirection="column" h="100%" w="100%" bg="var(--bg-color)" color="var(--text-color)" transition="background-color 0.5s" overflow="hidden">
      {/* Header */}
      <Box flexShrink={0} zIndex={30} h="calc(56px + env(safe-area-inset-top))">
        <Header
          onOpenNav={() => setIsNavOpen(true)}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenSearch={() => setIsSearchOpen(true)}
          onOpenProfile={() => setIsProfileOpen(true)}
          onOpenVersePicker={() => openVersePicker('navigate')}
          title={currentBook ? `${currentBook.name} ${currentChapter}` : 'Bible Reader'}
          isFocusMode={isFocusMode}
          onToggleFocusMode={() => setIsFocusMode(!isFocusMode)}
          theme={themeState} // Use themeState instead of theme
          onShareApp={handleShareApp}
          onOpenPlans={() => setIsPlansOpen(true)}
          onOpenCompare={() => setCompare({ open: true, verse: null })}
          onOpenStudy={() => { setNoteDraft(null); setStudyOpen(true); }}
          onPrint={handlePrint}
          onExportAudio={handleExportAudio}
          onOpenCommentary={() => setCommentary({ open: true, verse: null })}
          hideTitle={embed.on}
          hideProfile={embed.on}
        />
      </Box>

      {/* Main Content */}
      <Box
        ref={mainContentRef}
        id="main-content"
        flexGrow={1}
        overflowY="auto"
        className="custom-scrollbar"
        scrollBehavior="smooth"
        pb={playerMode === 'full' ? '240px' : playerMode === 'mini' ? '110px' : '72px'}
        pt={2}
      >
        <Box px={{ base: 4, md: 8 }} pt={4} maxW="var(--reader-max-width, 56rem)" mx="auto" minH="100%" dir={availableVersions.find(v => v.id === selectedVersionId)?.dir || 'ltr'}>
          {loading ? (
            <SkeletonLoader />
          ) : error ? (
            <Box textAlign="center" p={10} color="var(--danger-color)" className="animate-fade-in" bg="var(--surface-color)" borderRadius="lg">{error}</Box>
          ) : chapterContent ? (
            <>
              {plan.active && plan.today > 0 && !plan.isDayDone(plan.today - 1) && !isFocusMode && (
                <Box as="button" onClick={() => setIsPlansOpen(true)} w="full" textAlign="left" mb={3} px={4} py={3} borderRadius="xl" border="1px solid" borderColor="var(--border-color)" bg="rgba(var(--accent-color-rgb), 0.08)" _hover={{ bg: 'rgba(var(--accent-color-rgb), 0.14)' }}>
                  <Text fontSize="xs" fontWeight="bold" letterSpacing="wider" color="var(--accent-color)">TODAY'S PLAN • DAY {plan.today}</Text>
                  <Text fontFamily="serif">{formatReading(plan.days[plan.today - 1] || [])}</Text>
                </Box>
              )}
              <Reader
                content={chapterContent}
                fontSize={fontSize}
                onPrev={() => navigateChapter('prev')}
                onNext={() => navigateChapter('next')}
                onVerseSelect={handleVerseSelect}
                currentlySpeakingVerse={currentlySpeakingVerse}
                onShare={showToast}
                highlightVerse={highlightVerse}
                onHighlightComplete={() => setHighlightVerse(null)}
                progress={stats.progress[selectedVersionId]}
                markVerseAsRead={(v) => {
                  if (currentBook) {
                    const res = markVerseAsRead(selectedVersionId, currentBook.name, currentChapter, v, chapterContent.verses.length);
                    handleGamificationEvents(res);
                  }
                }}
                onMarkChapterAsRead={handleMarkChapterAsRead}
                isFocusMode={isFocusMode}
                isFavorite={isFavorite}
                addFavorite={addFavorite}
                removeFavorite={removeFavorite}
                isBookmarked={isBookmarked}
                addBookmark={addBookmark}
                removeBookmark={removeBookmark}
                versionId={selectedVersionId}
                totalChapters={currentBook?.chapters || 0}
                onChapterSelect={handleReaderChapterSelect}
                onStartJournalFromVerse={handleStartJournalFromVerse}
                addHighlight={addHighlight}
                removeHighlight={removeHighlight}
                getHighlightColor={getHighlightColor}
                verseOfTheDay={verseOfTheDay}
                vodLoading={vodLoading}
                onShareVerseOfTheDay={handleShareVerseOfTheDay}
                onOpenCrossRefs={(v) => setCrossRefTarget({ book: chapterContent.book, chapter: chapterContent.chapter, verse: v.verse, text: v.text })}
                onOpenCompare={(v) => setCompare({ open: true, verse: v.verse })}
                onAddNote={handleAddNote}
                onMemorize={handleMemorize}
                onImageCard={(v) => setImageCard({ book: chapterContent.book, chapter: chapterContent.chapter, verse: v.verse, text: v.text, versionName: versionLabel })}
                redLetter={readingPrefs.redLetter}
                strongsOn={readingPrefs.strongs}
                onStrongs={setStrongsNums}
                onWordStudy={(v) => setWordStudy({ book: chapterContent.book, chapter: chapterContent.chapter, verse: v.verse })}
                onCommentary={(v) => setCommentary({ open: true, verse: v.verse })}
              />
            </>
          ) : null}
        </Box>
      </Box>

      {/* Audio Controls */}
      <TTSControls
        isSpeaking={isSpeaking}
        isPaused={isPaused}
        play={() => play()}
        pause={pause}
        stop={stop}
        onNext={nextVerse}
        onPrevious={previousVerse}
        onTogglePiP={togglePiP}
        isPiPSupported={isPiPSupported}
        settings={settings}
        updateSetting={updateSetting}
        applyPreset={applyPreset}
        currentBook={currentBookName}
        currentChapter={currentChapterNumber}
        onSpeakLocation={speakLocation}
        isBuffering={isBuffering}
        slowVoice={neuralRtf > 1.2}
        neuralState={neuralState}
        sleepMinutes={sleepMinutes}
        onSleepMinutes={setSleepMinutes}
        onOpenAudioSettings={() => setIsSettingsOpen(true)}
        mode={playerMode}
        onModeChange={setPlayerMode}
      />

      <Navigator
        isOpen={isNavOpen}
        onClose={() => setIsNavOpen(false)}
        books={books}
        onSelectChapter={handleSelectChapter}
        currentBookName={currentBook?.name}
        recent={recentPlaces.slice(1)}
        onSelectRecent={(b, c) => { navigateToVerse(b, c, 1); setIsNavOpen(false); }}
        getChapterProgress={(b, c) => getChapterProgress(selectedVersionId, b, c)}
      />
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        fontSize={fontSize}
        onFontSizeChange={setFontSize}
        availableVoices={availableVoices}
        selectedVoice={selectedVoice}
        onVoiceChange={handleVoiceChange}
        currentTheme={themeState} // Use themeState
        onThemeChange={setThemeState} // Use setThemeState
        canInstallPWA={embed.on ? false : canInstallPWA}
        onInstallPWA={promptToInstallPWA}
        currentFont={font}
        onFontChange={setFont}
        onImportData={handleImportData}
        availableVersions={availableVersions}
        selectedVersionId={selectedVersionId}
        onVersionChange={handleVersionChange}
        readingGoal={readingGoal}
        onGoalChange={setReadingGoal}
        storageStatus={storageStatus}
        downloadVersion={downloadVersion}
        removeVersion={handleRemoveVersion}
        onOpenLibrary={() => { setIsSettingsOpen(false); setIsLibraryOpen(true); }}
        notificationSettings={notificationSettings}
        onUpdateNotifications={updateNotificationSettings}
        onRequestNotificationPermission={requestNotificationPermission}
        ttsSettings={settings}
        updateTtsSetting={updateSetting}
        neuralState={neuralState}
        onDownloadNeural={downloadNeuralVoice}
        onRemoveNeural={removeNeuralVoice}
        isOnline={isOnline}
        readingPrefs={readingPrefs}
        onReadingPrefs={updateReadingPrefs}
        onRestored={() => window.location.reload()}
      />
      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onSelectResult={handleSearchResultSelect}
        availableVersions={availableVersions}
        currentVersionId={selectedVersionId}
      />
      <ProfileModal
        isOpen={isProfileOpen && !embed.on}
        onClose={() => setIsProfileOpen(false)}
        stats={stats}
        favorites={favorites}
        onNavigate={handleFavoriteNavigate}
        onRemoveFavorite={removeFavorite}
        bookmarks={bookmarks}
        onBookmarkNavigate={handleBookmarkNavigate}
        onRemoveBookmark={removeBookmark}
        readingGoal={readingGoal}
        goalProgress={goalProgress}
        journalEntries={journalEntries}
        onOpenJournalEntry={handleOpenJournalEntry}
        highlights={highlights}
        onHighlightNavigate={handleHighlightNavigate}
        onRemoveHighlight={removeHighlight}
      />
      <VersePickerModal
        isOpen={isVersePickerOpen}
        onClose={() => setIsVersePickerOpen(false)}
        books={books}
        currentBook={currentBook}
        currentChapter={currentChapter}
        onNavigate={handleVersePickerNavigate}
        versionId={selectedVersionId}
        getBookContent={getBookContent}
        mode={versePickerMode}
      />
      <JournalEditorModal
        isOpen={isJournalEditorOpen}
        onClose={() => { setIsJournalEditorOpen(false); setActiveJournalEntry(null); }}
        entry={activeJournalEntry}
        onSave={handleSaveJournalEntry}
        onDelete={removeJournalEntry}
        onAddVerseReference={(entry) => {
          setActiveJournalEntry(entry);
          setIsJournalEditorOpen(false);
          openVersePicker('journal');
        }}
      />
      <LibraryModal isOpen={isLibraryOpen} onClose={() => setIsLibraryOpen(false)} isOnline={isOnline} onToast={showToast}
        installedIds={new Set(availableVersions.filter(v => storageStatus.versions[v.id]?.processed).map(v => v.id))}
        onInstall={async (meta, books) => { await installLibraryVersion(meta, books); }} />
      <PlansModal isOpen={isPlansOpen} onClose={() => setIsPlansOpen(false)} plan={plan} onOpenChapter={(b, c) => navigateToVerse(b, c, 1)} onListen={handleListenToPlan} />
      <CrossRefsModal isOpen={!!crossRefTarget} onClose={() => setCrossRefTarget(null)} target={crossRefTarget} versionId={selectedVersionId}
        onNavigate={(b, c, v) => navigateToVerse(b, c, v)} />
      <CompareModal isOpen={compare.open} onClose={() => setCompare({ open: false, verse: null })} book={currentBook?.name || ''} chapter={currentChapter}
        focusVerse={compare.verse} versions={availableVersions.filter(v => v.id === selectedVersionId || storageStatus.versions[v.id]?.processed)} currentVersionId={selectedVersionId} />
      <StudyModal isOpen={studyOpen} onClose={() => { setStudyOpen(false); setNoteDraft(null); }} study={study} tab={studyTab} onTab={setStudyTab}
        draft={noteDraft} onClearDraft={() => setNoteDraft(null)} onNavigate={(b, c, v) => navigateToVerse(b, c, v)} onToast={showToast} />
      <StrongsModal isOpen={!!strongsNums} onClose={() => setStrongsNums(null)} numbers={strongsNums || []} onNavigate={(b, c, v) => navigateToVerse(b, c, v)} />
      <WordStudyModal isOpen={!!wordStudy} onClose={() => setWordStudy(null)} target={wordStudy} onNavigate={(b, c, v) => navigateToVerse(b, c, v)} />
      <CommentaryModal isOpen={commentary.open} onClose={() => setCommentary({ open: false, verse: null })} book={currentBook?.name || ''} chapter={currentChapter} focusVerse={commentary.verse} isOnline={isOnline} />
      <ShareCardModal isOpen={!!imageCard} onClose={() => setImageCard(null)} verse={imageCard} onToast={showToast} />
      {audioExport && (
        <Box position="fixed" bottom="calc(var(--player-offset, 96px) + 24px)" left={4} right={4} zIndex={55} mx="auto" maxW="sm" className="glass-effect animate-scale-in" borderRadius="xl" p={4} boxShadow="2xl" role="status">
          <Text fontSize="sm" fontWeight="semibold" mb={2}>Creating audio… {Math.round(audioExport.progress * 100)}%</Text>
          <Box h="6px" borderRadius="full" bg="var(--border-color)" overflow="hidden"><Box h="full" w={`${audioExport.progress * 100}%`} bg="var(--accent-color)" transition="width .3s" /></Box>
          <Box as="button" mt={2} fontSize="xs" color="var(--accent-color)" onClick={() => { audioExport.cancel.cancelled = true; }}>Cancel</Box>
        </Box>
      )}
      <CustomToast message={toastMessage} />
    </Box>
  );
}

export default function App() {
  return (
    <ChakraProvider theme={theme}>
      <MainApp />
    </ChakraProvider>
  );
}