// One-off: adds embed mode (hide install/profile/header title), ?ref/?version/?theme deep link and the postMessage bridge to App.tsx.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const appPath = path.join(root, 'App.tsx');
let s = fs.readFileSync(appPath, 'utf8');
const must = (cond, msg) => { if (!cond) { console.error('PATCH FAILED: ' + msg); process.exit(1); } };
const rep = (old, neu, label) => { must(s.includes(old), label + ' (not found)'); s = s.replace(old, neu); };

rep(
  "import { importUserData } from './utils/userData';",
  "import { importUserData } from './utils/userData';\nimport { embedParams, parseRef, osisRef, postToHost } from './utils/embed';\nimport { availableThemes } from './themes';",
  'imports',
);

rep(
  `  const [selectedVersionId, setSelectedVersionId] = useState<string>(() => {
    return localStorage.getItem('bible-reader-version') || 'kjv';
  });`,
  `  // Embed mode: opened inside the church app iframe (/bible/?embed=1&ref=PSA.23&version=kjv&theme=dark).
  const embed = useMemo(() => embedParams(), []);
  const [selectedVersionId, setSelectedVersionId] = useState<string>(() => {
    return embed.version || localStorage.getItem('bible-reader-version') || 'kjv';
  });
  useEffect(() => {
    if (!embed.theme) return;
    const t = availableThemes.find(x => x.id === (embed.theme === 'dark' ? 'dark-paper' : 'light-paper'));
    if (t) setThemeState(t);
  }, []);`,
  'version init + embed theme',
);

rep(
  `  const versionLabel = availableVersions.find(v => v.id === selectedVersionId)?.name || selectedVersionId;`,
  `  // Embed mode: open the deep-linked passage once books load, mirror the chapter to the host, and accept goto/theme messages.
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

  const versionLabel = availableVersions.find(v => v.id === selectedVersionId)?.name || selectedVersionId;`,
  'embed effects',
);

rep(
  `      plan.markChapterRead(currentBook.name, currentChapter);
    }
  }, [currentBook, chapterContent, selectedVersionId, markChapterAsRead, currentChapter, plan.markChapterRead]);`,
  `      plan.markChapterRead(currentBook.name, currentChapter);
      if (embed.on) postToHost({ type: 'bible:progress', plan: plan.plan?.id || 'reader', day: Math.max(plan.today, 1), done: true, ref: osisRef(currentBook.name, currentChapter) });
    }
  }, [currentBook, chapterContent, selectedVersionId, markChapterAsRead, currentChapter, plan.markChapterRead, plan.plan, plan.today, embed.on]);`,
  'progress bridge',
);

rep(
  `  const handleShareApp = useCallback(async () => {
    const shareData = {`,
  `  const handleShareApp = useCallback(async () => {
    if (embed.on) {
      postToHost({ type: 'bible:share', ref: currentBook ? osisRef(currentBook.name, currentChapter) : '', text: currentBook ? \`\${currentBook.name} \${currentChapter} - Perfecting Centre Church\` : 'Bible - Perfecting Centre Church' });
      return;
    }
    const shareData = {`,
  'share bridge',
);
rep(
  `      showToast('Link copied!');
    }
  }, [showToast]);`,
  `      showToast('Link copied!');
    }
  }, [showToast, embed.on, currentBook, currentChapter]);`,
  'share deps',
);

rep(
  `  const handleSaveJournalEntry = useCallback((entry: JournalEntry) => {
    entry.id === 'new' ? addJournalEntry(entry) : updateJournalEntry(entry);
    setActiveJournalEntry(null);
  }, [addJournalEntry, updateJournalEntry]);`,
  `  const handleSaveJournalEntry = useCallback((entry: JournalEntry) => {
    entry.id === 'new' ? addJournalEntry(entry) : updateJournalEntry(entry);
    if (embed.on && entry.content?.trim()) {
      const r = entry.references?.[0];
      postToHost({ type: 'bible:note', ref: r ? osisRef(r.book, r.chapter, r.verse) : '', text: entry.content.trim().slice(0, 4000) });
    }
    setActiveJournalEntry(null);
  }, [addJournalEntry, updateJournalEntry, embed.on]);`,
  'note bridge',
);

rep(
  `          onOpenCommentary={() => setCommentary({ open: true, verse: null })}
        />`,
  `          onOpenCommentary={() => setCommentary({ open: true, verse: null })}
          hideTitle={embed.on}
          hideProfile={embed.on}
        />`,
  'header props',
);

rep(
  `      <ProfileModal
        isOpen={isProfileOpen}`,
  `      <ProfileModal
        isOpen={isProfileOpen && !embed.on}`,
  'profile modal hidden in embed',
);

rep(
  `        canInstallPWA={canInstallPWA}`,
  `        canInstallPWA={embed.on ? false : canInstallPWA}`,
  'install hidden in embed',
);

fs.writeFileSync(appPath, s);

// Header.tsx: optional hideTitle / hideProfile
const hPath = path.join(root, 'components', 'Header.tsx');
let h = fs.readFileSync(hPath, 'utf8');
const hrep = (old, neu, label) => { must(h.includes(old), 'Header: ' + label); h = h.replace(old, neu); };
hrep(
  `  onOpenCommentary: () => void;
}`,
  `  onOpenCommentary: () => void;
  hideTitle?: boolean;
  hideProfile?: boolean;
}`,
  'props',
);
hrep(
  `const Header: React.FC<HeaderProps> = ({ onOpenNav, onOpenSettings, onOpenSearch, onOpenProfile, onOpenVersePicker, title, isFocusMode, onToggleFocusMode, onShareApp, onOpenPlans, onOpenCompare, onOpenStudy, onPrint, onExportAudio, onOpenCommentary }) => {`,
  `const Header: React.FC<HeaderProps> = ({ onOpenNav, onOpenSettings, onOpenSearch, onOpenProfile, onOpenVersePicker, title, isFocusMode, onToggleFocusMode, onShareApp, onOpenPlans, onOpenCompare, onOpenStudy, onPrint, onExportAudio, onOpenCommentary, hideTitle, hideProfile }) => {`,
  'destructure',
);
hrep(
  `            <Text 
                fontSize="xl"`,
  `            {!hideTitle && <Text 
                fontSize="xl"`,
  'title open',
);
hrep(
  `                {title}
            </Text>`,
  `                {title}
            </Text>}`,
  'title close',
);
hrep(
  `        <HeaderButton onClick={onOpenProfile} ariaLabel="Profile and progress">
          <Icon name="user" style={{width:'24px', height:'24px'}} />
        </HeaderButton>`,
  `        {!hideProfile && (
          <HeaderButton onClick={onOpenProfile} ariaLabel="Profile and progress">
            <Icon name="user" style={{width:'24px', height:'24px'}} />
          </HeaderButton>
        )}`,
  'profile button',
);
fs.writeFileSync(hPath, h);
console.log('embedded mode patched');
