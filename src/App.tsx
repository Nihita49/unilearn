import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { backend } from './services/backend';
import type {
  AccessibilityMode,
  ChatMessage,
  Course,
  DailyChallenge,
  Feedback,
  LearnerInsights,
  LearningResource,
  ProgressData,
  Quiz,
  User,
} from './types';

type Page = 'home' | 'support' | 'community' | 'settings';
type SupportSection = 'courses' | 'resources' | 'progress' | 'help' | 'assistant';

type SpeechRecognitionAlternativeLike = {
  transcript: string;
};

type SpeechRecognitionResultLike = ArrayLike<SpeechRecognitionAlternativeLike> & {
  isFinal?: boolean;
};

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { resultIndex?: number; results: ArrayLike<SpeechRecognitionResultLike> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};

type CursorTip = {
  visible: boolean;
  x: number;
  y: number;
  text: string;
};

type ModeMeta = {
  label: string;
  icon: string;
  shortDescription: string;
  workspaceTitle: string;
  workspaceDescription: string;
  tools: string[];
  cardClass: string;
  iconWrapClass: string;
  textClass: string;
};

const PROFILE_IMAGE =
  'https://lh3.googleusercontent.com/aida-public/AB6AXuB6pFHt1OYyz9EPovBU0teVky2yi4B7NCODhYNNEb9n6jj3o975d_lffxkTXGyGiVkuFLJ5fvx36jS2llvtY9W5a9iRdQquMWeo87XMi9FZKU0WQq-KWEfGDxPkXz2_HugEXWw_8X4qwPRC9PbzBbzDFHMdnh-oA-7Z_WOU0DMMLtPmmAU3xhKcGq88R_3kJeyYtG9g7IZQH5YoIM2gRTDDMdtHFEtjhdI45VOmv7hyU7EhR_i3Bpfc9ecCwxv25IP41ZAPNHwCU8g';

const MODE_META: Record<AccessibilityMode, ModeMeta> = {
  blind: {
    label: 'Visual Impairment',
    icon: 'visibility_off',
    shortDescription: 'Cursor-aware screen reading, strong focus states, audio-first learning, and keyboard-friendly navigation.',
    workspaceTitle: 'Visual Support Workspace',
    workspaceDescription: 'Open one guided page with listening controls, current learning, resources, progress, and a stronger tutor.',
    tools: ['Cursor-aware text to speech', 'Audio study guidance', 'Pause or resume reading', 'Large focus outlines'],
    cardClass: 'bg-primary-container',
    iconWrapClass: 'bg-primary text-white',
    textClass: 'text-primary',
  },
  dyslexia: {
    label: 'Dyslexia Support',
    icon: 'font_download',
    shortDescription: 'Clear dyslexia-friendly type, wider spacing, chunked reading, and simpler course materials.',
    workspaceTitle: 'Dyslexia Reading Workspace',
    workspaceDescription: 'See lessons, reading resources, and assistant help with clearly adjusted type and spacing.',
    tools: ['Dyslexia-friendly font', 'Readable spacing', 'Chunked explanations', 'Simplified AI responses'],
    cardClass: 'bg-secondary-container',
    iconWrapClass: 'bg-secondary text-white',
    textClass: 'text-secondary',
  },
  hearing: {
    label: 'Hearing Impairment',
    icon: 'hearing_disabled',
    shortDescription: 'Caption-first study support, visual alerts, text-based tutoring, and clear written feedback.',
    workspaceTitle: 'Hearing Support Workspace',
    workspaceDescription: 'Work from one visual learning page with written cues, caption support, and strong text resources.',
    tools: ['Persistent captions', 'Visual explanations', 'Written AI tutoring', 'Clear text-based challenge feedback'],
    cardClass: 'bg-[#e8f4f8]',
    iconWrapClass: 'bg-primary-dim text-white',
    textClass: 'text-primary-dim',
  },
  speech: {
    label: 'Speech Disability',
    icon: 'keyboard_voice',
    shortDescription: 'Text-first interaction, quick response buttons, longer input targets, and reduced speaking demands.',
    workspaceTitle: 'Speech Support Workspace',
    workspaceDescription: 'Everything is organized for text communication, guided actions, and reduced pressure to speak.',
    tools: ['Text-first AI', 'Quick reply prompts', 'Large writing controls', 'Low-pressure communication flow'],
    cardClass: 'bg-tertiary-container',
    iconWrapClass: 'bg-tertiary text-white',
    textClass: 'text-tertiary',
  },
};

const SECTION_LABELS: Record<SupportSection, string> = {
  courses: 'Courses',
  resources: 'Resources',
  progress: 'Progress',
  help: 'Learning Help',
  assistant: 'AI Assistant',
};

const RESOURCE_PILL: Record<LearningResource['type'], string> = {
  article: 'bg-primary/10 text-primary',
  video: 'bg-secondary-container text-on-secondary-container',
  practice: 'bg-tertiary-container text-on-tertiary-container',
  worksheet: 'bg-surface-container-high text-on-surface',
  podcast: 'bg-primary-container/40 text-on-primary-container',
};

const PAGE_LABELS: Record<Page, string> = {
  home: 'Home',
  support: 'Support Workspace',
  community: 'Community',
  settings: 'Settings',
};

const COMMUNITY_PARTNERS = [
  {
    title: 'National Association of the Deaf',
    tag: 'NGO Connection',
    description: 'Advocacy and support for deaf learners and families.',
    url: 'https://www.nad.org/',
  },
  {
    title: 'Hearing Loss Association of America',
    tag: 'Peer Support',
    description: 'Local support, hearing access, and family guidance.',
    url: 'https://www.hearingloss.org/',
  },
  {
    title: 'CommunicationFIRST',
    tag: 'Speech Rights',
    description: 'Communication rights and AAC-friendly support.',
    url: 'https://communicationfirst.org/',
  },
  {
    title: 'National Federation of the Blind',
    tag: 'Independent Living',
    description: 'Mentoring, training, and support for blind learners.',
    url: 'https://nfb.org/',
  },
];

const COMMUNITY_WORKSHOPS = [
  {
    title: 'Family Sign Language Starter Circle',
    partner: 'ASL Connect — Gallaudet University',
    schedule: 'Weekly online starter workshop',
    description: 'Learn everyday signs for home and school.',
    url: 'https://www.gallaudet.edu/asl-connect/',
  },
  {
    title: 'Caption-First Learning at Home',
    partner: 'HLAA community education inspired track',
    schedule: 'Monthly family skills session',
    description: 'Use captions, transcripts, and replay tools better.',
    url: 'https://www.hearingloss.org/',
  },
  {
    title: 'Supported Communication for Speech Disability',
    partner: 'CommunicationFIRST resource workshop',
    schedule: 'Biweekly guided practice group',
    description: 'Build calm, AAC-friendly communication routines.',
    url: 'https://communicationfirst.org/',
  },
];

const COMMUNITY_WELLBEING = [
  {
    title: 'NAMI Family Mental Health Support',
    description: 'Support for stress, anxiety, and burnout.',
    url: 'https://www.nami.org/',
  },
  {
    title: 'Mental Health America Screening & Tools',
    description: 'Quick tools and early-support guidance.',
    url: 'https://mhanational.org/',
  },
  {
    title: '988 Crisis Lifeline',
    description: 'Immediate call or text support in crisis.',
    url: 'https://988lifeline.org/',
  },
];

const COMMUNITY_VALUES = [
  {
    title: 'Education for all',
    description: 'Learning should be open to every learner.',
  },
  {
    title: 'Accessibility support',
    description: 'Captions, readable text, and simple access come first.',
  },
  {
    title: 'Family support',
    description: 'Families, caregivers, and learners grow together here.',
  },
  {
    title: 'Trusted help',
    description: 'We share useful support, workshops, and real connections.',
  },
];

const FONT_SCALE_MIN = 1;
const FONT_SCALE_MAX = 1.6;
const FONT_SCALE_STEP = 0.1;

function clampFontScale(scale: number) {
  return Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, Number(scale.toFixed(2))));
}

function shouldUseVoiceAssistant(mode: AccessibilityMode | null | undefined) {
  return mode === 'blind' || mode === 'dyslexia' || mode === 'speech';
}

function buildAssistantGreeting(name: string, mode: AccessibilityMode | null, currentCourse?: string) {
  const courseText = currentCourse ? ` Your current learning focus is ${currentCourse}.` : '';
  if (mode === 'blind') {
    return `Hello ${name}. I am Uni, your voice assistant for visual support.${courseText} I can read the page, answer questions aloud, explain lessons step by step, and guide you through progress, resources, and quizzes.`;
  }
  if (mode === 'dyslexia') {
    return `Hello ${name}. I am Uni, your reading-friendly voice assistant.${courseText} I can explain ideas in simpler language, break lessons into smaller steps, and read answers aloud whenever you need support.`;
  }
  if (mode === 'speech') {
    return `Hello ${name}. I am Uni, your communication support voice assistant.${courseText} You can use short text, quick prompts, or voice input, and I will respond clearly with calm step-by-step help.`;
  }
  return `Hello ${name}. I am Uni, your learning assistant.${courseText} Ask me about lessons, progress, resources, or revision support any time.`;
}

function MaterialIcon({ icon, className = '' }: { icon: string; className?: string }) {
  return <span className={`material-symbols-outlined ${className}`}>{icon}</span>;
}

function ToggleSwitch({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${checked ? 'bg-primary' : 'bg-outline-variant'}`}
    >
      <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </button>
  );
}

function StatCard({ title, value, accent, subtitle }: { title: string; value: string; accent: string; subtitle?: string }) {
  return (
    <div className="rounded-xl bg-surface-container-lowest p-5 shadow-sm">
      <div className={`mb-2 text-3xl font-extrabold ${accent}`}>{value}</div>
      <div className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">{title}</div>
      {subtitle ? <div className="mt-2 text-sm text-on-surface-variant">{subtitle}</div> : null}
    </div>
  );
}

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [dailyChallenge, setDailyChallenge] = useState<DailyChallenge | null>(null);
  const [progressData, setProgressData] = useState<ProgressData[]>([]);
  const [insights, setInsights] = useState<LearnerInsights | null>(null);
  const [resourceResults, setResourceResults] = useState<LearningResource[]>([]);
  const [currentPage, setCurrentPage] = useState<Page>('home');
  const [activeSection, setActiveSection] = useState<SupportSection>('courses');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [currentQuiz, setCurrentQuiz] = useState<Quiz | null>(null);
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizResult, setQuizResult] = useState<{ score: number; total: number; passed: boolean } | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [quickReply, setQuickReply] = useState('');
  const [resourceSearch, setResourceSearch] = useState('');
  const [aiHint, setAiHint] = useState('Ask Uni for a focused hint about your current lesson.');
  const [loadingMessage, setLoadingMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [captionText, setCaptionText] = useState('Captions and spoken text will appear here.');
  const [ttsPaused, setTtsPaused] = useState(false);
  const [cursorTip, setCursorTip] = useState<CursorTip>({ visible: false, x: 0, y: 0, text: '' });
  const [feedbackType, setFeedbackType] = useState<Feedback['type']>('improvement');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [feedbackNotice, setFeedbackNotice] = useState('');
  const [profileName, setProfileName] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [dailyAnswerIndex, setDailyAnswerIndex] = useState<number | null>(null);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [lastAssistantReply, setLastAssistantReply] = useState('');

  const speechRecognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const hoverSpeakTimeoutRef = useRef<number | null>(null);
  const assistantStreamTimeoutRef = useRef<number | null>(null);
  const lastAssistantGreetingRef = useRef('');
  const hoveredSpeakElementRef = useRef<HTMLElement | null>(null);
  const coursesSectionRef = useRef<HTMLElement | null>(null);
  const resourcesSectionRef = useRef<HTMLElement | null>(null);
  const progressSectionRef = useRef<HTMLElement | null>(null);
  const helpSectionRef = useRef<HTMLElement | null>(null);
  const assistantSectionRef = useRef<HTMLElement | null>(null);
  const chatLogRef = useRef<HTMLDivElement | null>(null);

  const applyBodyPreferences = useCallback((nextUser: User | null) => {
    const body = document.body;
    ['blind', 'dyslexia', 'hearing', 'speech'].forEach((mode) => body.classList.remove(`mode-${mode}`));
    body.classList.remove('high-contrast', 'large-text');
    body.style.setProperty('--app-font-scale', '1');
    if (!nextUser) {
      return;
    }
    if (nextUser.accessibilityMode) {
      body.classList.add(`mode-${nextUser.accessibilityMode}`);
    }
    if (nextUser.highContrast) {
      body.classList.add('high-contrast');
    }
    const fontScale = clampFontScale(nextUser.fontScale ?? (nextUser.largeText ? 1.2 : 1));
    body.style.setProperty('--app-font-scale', `${fontScale}`);
    if (fontScale > 1.01 || nextUser.largeText) {
      body.classList.add('large-text');
    }
  }, []);

  const showLoading = useCallback((message: string) => {
    setLoadingMessage(message);
    setIsLoading(true);
  }, []);

  const hideLoading = useCallback(() => {
    setIsLoading(false);
    setLoadingMessage('');
  }, []);

  const clearHoveredTarget = useCallback(() => {
    if (hoverSpeakTimeoutRef.current) {
      window.clearTimeout(hoverSpeakTimeoutRef.current);
      hoverSpeakTimeoutRef.current = null;
    }
    hoveredSpeakElementRef.current?.classList.remove('cursor-reader-target');
    hoveredSpeakElementRef.current = null;
  }, []);

  const speak = useCallback(
    (text: string, force = false) => {
      setCaptionText(text);
      if ((user?.accessibilityMode !== 'blind' && !force) || ttsPaused || !('speechSynthesis' in window)) {
        return;
      }
      const synth = window.speechSynthesis;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.95;
      utterance.pitch = 1.02;
      synth.speak(utterance);
    },
    [ttsPaused, user?.accessibilityMode],
  );

  const setReaderPaused = useCallback(
    (paused: boolean) => {
      setTtsPaused(paused);
      window.speechSynthesis?.cancel();
      if (paused) {
        setCaptionText('Screen reader paused. Move again after resuming to continue reading.');
        setCursorTip((previous) => ({ ...previous, visible: false }));
      } else {
        setCaptionText('Screen reader resumed. Move your cursor over content to hear it.');
      }
    },
    [],
  );

  const queueAssistantGreeting = useCallback((targetUser: User, courseTitle?: string) => {
    const greeting = buildAssistantGreeting(targetUser.name, targetUser.accessibilityMode, courseTitle);
    const greetingKey = `${targetUser.accessibilityMode ?? 'general'}:${courseTitle ?? 'none'}:${targetUser.name}`;
    if (lastAssistantGreetingRef.current === greetingKey) {
      return;
    }
    lastAssistantGreetingRef.current = greetingKey;
    const greetingMessage: ChatMessage = {
      id: `assistant-greeting-${Date.now()}`,
      role: 'assistant',
      content: greeting,
      timestamp: new Date().toISOString(),
    };
    setChatHistory((previous) => {
      if (previous.some((message) => message.content === greeting)) {
        return previous;
      }
      return previous.length === 0 ? [greetingMessage] : [...previous, greetingMessage];
    });
    setLastAssistantReply(greeting);
    setCaptionText(greeting);
    if (shouldUseVoiceAssistant(targetUser.accessibilityMode)) {
      speak(greeting, true);
    }
  }, [speak]);

  const refreshCoreData = useCallback(async () => {
    const [nextUser, nextCourses, nextChallenge, nextProgress, nextInsights] = await Promise.all([
      backend.getUser('1'),
      backend.getCourses(),
      backend.getDailyChallenge(),
      backend.getProgressData(),
      backend.getLearnerInsights('1'),
    ]);
    setUser(nextUser);
    setCourses(nextCourses);
    setDailyChallenge(nextChallenge);
    setProgressData(nextProgress);
    setInsights(nextInsights);
    setProfileName(nextUser.name);
    setProfileEmail(nextUser.email);
    setSelectedCourseId((previous) => previous || nextInsights.currentFocusCourseId || nextCourses.find((course) => course.enrolled)?.id || nextCourses[0]?.id || '');
    applyBodyPreferences(nextUser);
  }, [applyBodyPreferences]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      showLoading('Loading your support workspace...');
      try {
        const [nextUser, nextCourses, nextChallenge, nextProgress, nextInsights] = await Promise.all([
          backend.getUser('1'),
          backend.getCourses(),
          backend.getDailyChallenge(),
          backend.getProgressData(),
          backend.getLearnerInsights('1'),
        ]);
        if (!active) {
          return;
        }
        setUser(nextUser);
        setCourses(nextCourses);
        setDailyChallenge(nextChallenge);
        setProgressData(nextProgress);
        setInsights(nextInsights);
        setProfileName(nextUser.name);
        setProfileEmail(nextUser.email);
        setSelectedCourseId(nextInsights.currentFocusCourseId || nextCourses.find((course) => course.enrolled)?.id || nextCourses[0]?.id || '');
        applyBodyPreferences(nextUser);
      } finally {
        if (active) {
          hideLoading();
        }
      }
    };
    void load();
    return () => {
      active = false;
      speechRecognitionRef.current?.stop();
      if (assistantStreamTimeoutRef.current) {
        window.clearTimeout(assistantStreamTimeoutRef.current);
        assistantStreamTimeoutRef.current = null;
      }
      window.speechSynthesis?.cancel();
      clearHoveredTarget();
    };
  }, [applyBodyPreferences, clearHoveredTarget, hideLoading, showLoading]);

  useEffect(() => {
    const log = chatLogRef.current;
    if (!log) {
      return;
    }
    log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' });
  }, [assistantBusy, chatHistory, voiceTranscript]);

  useEffect(() => {
    if (!selectedCourseId) {
      setResourceResults([]);
      return;
    }
    let active = true;
    const runSearch = async () => {
      const results = await backend.searchResources(resourceSearch, selectedCourseId);
      if (active) {
        setResourceResults(results);
      }
    };
    void runSearch();
    return () => {
      active = false;
    };
  }, [resourceSearch, selectedCourseId]);

  const selectedCourse = useMemo(
    () => courses.find((course) => course.id === selectedCourseId) ?? courses.find((course) => course.enrolled) ?? courses[0] ?? null,
    [courses, selectedCourseId],
  );

  useEffect(() => {
    if (!selectedCourseId && selectedCourse?.id) {
      setSelectedCourseId(selectedCourse.id);
    }
  }, [selectedCourse, selectedCourseId]);

  useEffect(() => {
    if (!user || !selectedCourse || !shouldUseVoiceAssistant(user.accessibilityMode)) {
      return;
    }
    if (chatHistory.length > 0) {
      return;
    }
    queueAssistantGreeting(user, selectedCourse.title);
  }, [chatHistory.length, queueAssistantGreeting, selectedCourse, user]);

  const selectedQuizId = useMemo(
    () => selectedCourse?.modules.find((module) => module.quizId)?.quizId ?? null,
    [selectedCourse],
  );

  useEffect(() => {
    let active = true;
    const loadQuiz = async () => {
      if (!selectedQuizId) {
        setCurrentQuiz(null);
        setQuizIndex(0);
        setQuizAnswers({});
        setQuizSubmitted(false);
        setQuizResult(null);
        return;
      }
      const quiz = await backend.getQuiz(selectedQuizId);
      if (!active) {
        return;
      }
      setCurrentQuiz(quiz);
      setQuizIndex(0);
      setQuizAnswers({});
      setQuizSubmitted(false);
      setQuizResult(null);
    };
    void loadQuiz();
    return () => {
      active = false;
    };
  }, [selectedQuizId]);

  const currentQuestion = currentQuiz?.questions[quizIndex] ?? null;
  const currentAnswer = currentQuestion ? quizAnswers[currentQuestion.id] : undefined;
  const correctCount = useMemo(() => {
    if (!currentQuiz) {
      return 0;
    }
    return currentQuiz.questions.reduce((total, question) => {
      return total + (quizAnswers[question.id] === question.correctAnswer ? 1 : 0);
    }, 0);
  }, [currentQuiz, quizAnswers]);

  const activeCourses = useMemo(() => courses.filter((course) => course.enrolled), [courses]);
  const availableCourses = useMemo(() => courses.filter((course) => !course.enrolled), [courses]);
  const overallProgress = useMemo(() => {
    if (activeCourses.length === 0) {
      return 0;
    }
    return Math.round(activeCourses.reduce((sum, course) => sum + course.progress, 0) / activeCourses.length);
  }, [activeCourses]);
  const fontScalePercent = useMemo(() => Math.round((user?.fontScale ?? 1) * 100), [user?.fontScale]);
  const averageScore = useMemo(() => {
    if (!user || user.quizScores.length === 0) {
      return insights?.weeklyAverageScore ?? 0;
    }
    return Math.round(user.quizScores.reduce((sum, score) => sum + score.score, 0) / user.quizScores.length);
  }, [insights?.weeklyAverageScore, user]);

  const weeklyChartData = useMemo(
    () => progressData.slice(-10).map((entry) => ({
      label: new Date(entry.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      score: entry.score,
      hours: Number(entry.hoursStudied.toFixed(1)),
    })),
    [progressData],
  );

  const subjectPerformanceData = useMemo(() => {
    const map = new Map<string, { totalScore: number; totalHours: number; count: number }>();
    progressData.forEach((entry) => {
      const previous = map.get(entry.subject) ?? { totalScore: 0, totalHours: 0, count: 0 };
      map.set(entry.subject, {
        totalScore: previous.totalScore + entry.score,
        totalHours: previous.totalHours + entry.hoursStudied,
        count: previous.count + 1,
      });
    });
    return Array.from(map.entries())
      .map(([subject, value]) => ({
        subject,
        averageScore: Math.round(value.totalScore / value.count),
        hours: Number((value.totalHours / value.count).toFixed(1)),
      }))
      .sort((a, b) => b.averageScore - a.averageScore)
      .slice(0, 6);
  }, [progressData]);

  const recentProgress = useMemo(() => progressData.slice(-6).reverse(), [progressData]);
  const allResources = useMemo(() => {
    const resources = courses.flatMap((course) => [
      ...course.resources,
      ...course.modules.flatMap((module) => module.resources),
    ]);
    return resources.filter((resource, index, array) => array.findIndex((item) => item.id === resource.id) === index);
  }, [courses]);
  const currentResources = useMemo(() => {
    if (!selectedCourse) {
      return [];
    }
    const resources = [
      ...selectedCourse.resources,
      ...selectedCourse.modules.flatMap((module) => module.resources),
      ...resourceResults,
    ];
    return resources.filter((resource, index, array) => array.findIndex((item) => item.id === resource.id) === index);
  }, [resourceResults, selectedCourse]);
  const featuredCaptionedVideos = useMemo(() => {
    if (user?.accessibilityMode !== 'hearing' && user?.accessibilityMode !== 'speech') {
      return [];
    }
    const source = currentResources.length > 0 ? currentResources : allResources;
    return source
      .filter((resource) => resource.type === 'video')
      .filter((resource) => /caption|subtitle|transcript/i.test(resource.accessibleNote ?? '') || resource.type === 'video')
      .slice(0, 6);
  }, [allResources, currentResources, user?.accessibilityMode]);

  const currentModeMeta = user?.accessibilityMode ? MODE_META[user.accessibilityMode] : null;
  const scoreDelta = insights ? insights.weeklyAverageScore - insights.previousWeeklyAverageScore : 0;
  const hoursDelta = insights ? Number((insights.weeklyStudyHours - insights.previousWeeklyStudyHours).toFixed(1)) : 0;

  const scrollToSupportSection = useCallback((section: SupportSection) => {
    setActiveSection(section);
    const map: Record<SupportSection, HTMLElement | null> = {
      courses: coursesSectionRef.current,
      resources: resourcesSectionRef.current,
      progress: progressSectionRef.current,
      help: helpSectionRef.current,
      assistant: assistantSectionRef.current,
    };
    map[section]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const navigate = useCallback(
    (page: Page, section?: SupportSection) => {
      setCurrentPage(page);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (page === 'support' && section) {
        window.setTimeout(() => {
          scrollToSupportSection(section);
        }, 80);
      }
      if (user?.accessibilityMode === 'blind' && !ttsPaused) {
        speak(`Opened ${PAGE_LABELS[page]}.`, true);
      }
    },
    [scrollToSupportSection, speak, ttsPaused, user?.accessibilityMode],
  );

  const updateUserPreferences = useCallback(
    async (updates: Partial<User>) => {
      const nextUser = await backend.updateUser(updates);
      setUser(nextUser);
      applyBodyPreferences(nextUser);
      return nextUser;
    },
    [applyBodyPreferences],
  );

  const setMode = useCallback(
    async (mode: AccessibilityMode | null) => {
      showLoading('Applying accessibility workspace...');
      try {
        const nextUser = await updateUserPreferences({ accessibilityMode: mode });
        setUser(nextUser);
        setTtsPaused(false);
        setCurrentPage('support');
        setActiveSection('courses');
        lastAssistantGreetingRef.current = '';
        if (mode === 'blind') {
          speak('Visual support workspace opened. Move your cursor over content to hear it. Use the top bar to pause or resume, then open the AI section to ask questions by voice.', true);
        }
        if (mode === 'dyslexia') {
          setCaptionText('Dyslexia workspace active. Text now uses a clearer reading style with wider spacing.');
        }
        if (mode === 'hearing') {
          setCaptionText('Hearing workspace active. Captions and written guidance are now emphasized.');
        }
        if (mode === 'speech') {
          setCaptionText('Speech support workspace active. Text-first actions and quick replies are now emphasized.');
        }
        if (mode && shouldUseVoiceAssistant(mode)) {
          queueAssistantGreeting(nextUser, selectedCourse?.title);
        }
      } finally {
        hideLoading();
      }
    },
    [hideLoading, queueAssistantGreeting, selectedCourse?.title, showLoading, speak, updateUserPreferences],
  );

  const clearMode = useCallback(async () => {
    showLoading('Resetting accessibility preferences...');
    try {
      clearHoveredTarget();
      window.speechSynthesis?.cancel();
      const nextUser = await updateUserPreferences({
        accessibilityMode: null,
        highContrast: false,
        largeText: false,
        fontScale: 1,
      });
      setUser(nextUser);
      setTtsPaused(false);
      lastAssistantGreetingRef.current = '';
      setCaptionText('Accessibility settings reset.');
      setCursorTip((previous) => ({ ...previous, visible: false }));
    } finally {
      hideLoading();
    }
  }, [clearHoveredTarget, hideLoading, showLoading, updateUserPreferences]);

  const toggleHighContrast = useCallback(async () => {
    if (!user) {
      return;
    }
    await updateUserPreferences({ highContrast: !user.highContrast });
  }, [updateUserPreferences, user]);

  const adjustFontScale = useCallback(async (direction: -1 | 1) => {
    if (!user) {
      return;
    }
    const nextScale = clampFontScale((user.fontScale ?? 1) + (direction * FONT_SCALE_STEP));
    const nextUser = await updateUserPreferences({
      fontScale: nextScale,
      largeText: nextScale > 1.01,
    });
    setUser(nextUser);
    setCaptionText(`Text size set to ${Math.round(nextScale * 100)} percent.`);
    if (shouldUseVoiceAssistant(nextUser.accessibilityMode)) {
      speak(`Text size set to ${Math.round(nextScale * 100)} percent.`, true);
    }
  }, [speak, updateUserPreferences, user]);

  useEffect(() => {
    if (user?.accessibilityMode !== 'blind') {
      clearHoveredTarget();
      setCursorTip((previous) => ({ ...previous, visible: false }));
      return;
    }

    const updateTarget = (element: HTMLElement | null) => {
      if (hoveredSpeakElementRef.current === element) {
        return;
      }
      hoveredSpeakElementRef.current?.classList.remove('cursor-reader-target');
      clearHoveredTarget();
      hoveredSpeakElementRef.current = element;
      if (element) {
        element.classList.add('cursor-reader-target');
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      const candidate = document.elementFromPoint(event.clientX, event.clientY);
      const element = candidate instanceof HTMLElement ? candidate.closest('[data-speak]') : null;
      const target = element instanceof HTMLElement ? element : null;
      const text = target?.getAttribute('data-speak') ?? '';

      setCursorTip({
        visible: !ttsPaused && Boolean(text),
        x: event.clientX,
        y: event.clientY,
        text,
      });

      if (ttsPaused) {
        updateTarget(null);
        return;
      }

      if (target === hoveredSpeakElementRef.current) {
        return;
      }

      updateTarget(target);

      if (!target || !text) {
        window.speechSynthesis?.cancel();
        return;
      }

      hoverSpeakTimeoutRef.current = window.setTimeout(() => {
        if (hoveredSpeakElementRef.current === target && !ttsPaused) {
          speak(text, true);
        }
      }, 180);
    };

    const handleFocusIn = (event: FocusEvent) => {
      const element = event.target instanceof HTMLElement ? event.target.closest('[data-speak]') : null;
      if (!(element instanceof HTMLElement)) {
        return;
      }
      const text = element.getAttribute('data-speak');
      updateTarget(element);
      if (text && !ttsPaused) {
        speak(text, true);
      }
    };

    const handleLeave = () => {
      clearHoveredTarget();
      setCursorTip((previous) => ({ ...previous, visible: false }));
      window.speechSynthesis?.cancel();
    };

    document.addEventListener('pointermove', handlePointerMove, true);
    document.addEventListener('focusin', handleFocusIn);
    window.addEventListener('blur', handleLeave);
    document.addEventListener('pointerleave', handleLeave);

    return () => {
      document.removeEventListener('pointermove', handlePointerMove, true);
      document.removeEventListener('focusin', handleFocusIn);
      window.removeEventListener('blur', handleLeave);
      document.removeEventListener('pointerleave', handleLeave);
      handleLeave();
    };
  }, [clearHoveredTarget, speak, ttsPaused, user?.accessibilityMode]);

  const answerQuiz = useCallback(
    (answerIndex: number) => {
      if (!currentQuestion || currentAnswer !== undefined || quizSubmitted) {
        return;
      }
      const nextAnswers = { ...quizAnswers, [currentQuestion.id]: answerIndex };
      setQuizAnswers(nextAnswers);
      const isCorrect = answerIndex === currentQuestion.correctAnswer;
      const response = isCorrect
        ? `Correct. ${currentQuestion.explanation}`
        : `Incorrect. The correct answer is ${currentQuestion.options[currentQuestion.correctAnswer]}. ${currentQuestion.explanation}`;
      if (user?.accessibilityMode === 'blind') {
        speak(response, true);
      }
      if (user?.accessibilityMode === 'hearing') {
        setCaptionText(response);
      }
    },
    [currentAnswer, currentQuestion, quizAnswers, quizSubmitted, setCaptionText, speak, user?.accessibilityMode],
  );

  const submitQuiz = useCallback(async () => {
    if (!currentQuiz) {
      return;
    }
    showLoading('Submitting your quiz...');
    try {
      const answerMap = new Map(Object.entries(quizAnswers).map(([key, value]) => [key, value]));
      const result = await backend.submitQuiz(currentQuiz.id, answerMap);
      setQuizResult(result);
      setQuizSubmitted(true);
      await refreshCoreData();
      setCaptionText(`Quiz submitted. Score: ${result.score} percent.`);
      if (user?.accessibilityMode === 'blind') {
        speak(`Quiz submitted. Score: ${result.score} percent.`, true);
      }
    } finally {
      hideLoading();
    }
  }, [currentQuiz, hideLoading, quizAnswers, refreshCoreData, showLoading, speak, user?.accessibilityMode]);

  const nextQuestion = useCallback(async () => {
    if (!currentQuiz || !currentQuestion) {
      return;
    }
    if (currentAnswer === undefined) {
      setCaptionText('Please choose an answer first.');
      return;
    }
    if (quizIndex < currentQuiz.questions.length - 1) {
      setQuizIndex((previous) => previous + 1);
      setAiHint('Ask Uni for a focused hint about your current lesson.');
      return;
    }
    if (!quizSubmitted) {
      await submitQuiz();
      return;
    }
    setQuizIndex(0);
    setQuizAnswers({});
    setQuizSubmitted(false);
    setQuizResult(null);
  }, [currentAnswer, currentQuestion, currentQuiz, quizIndex, quizSubmitted, submitQuiz]);

  const prevQuestion = useCallback(() => {
    if (quizIndex > 0) {
      setQuizIndex((previous) => previous - 1);
    }
  }, [quizIndex]);

  const getAIHint = useCallback(async () => {
    if (!currentQuestion || !user) {
      return;
    }
    showLoading('Getting a stronger hint...');
    try {
      const hint = await backend.sendChatMessage(
        `Give me a hint for this question without telling the answer directly: ${currentQuestion.question}`,
        chatHistory,
        user.accessibilityMode,
        { currentCourseId: selectedCourseId, userId: user.id },
      );
      setAiHint(hint);
      if (user.accessibilityMode === 'blind') {
        speak(hint, true);
      }
    } finally {
      hideLoading();
    }
  }, [chatHistory, currentQuestion, hideLoading, selectedCourseId, showLoading, speak, user]);

  const streamAssistantReply = useCallback((messageId: string, reply: string) => {
    const parts = reply.match(/\S+\s*/g) ?? [reply];
    return new Promise<void>((resolve) => {
      let nextContent = '';
      let index = 0;

      const step = () => {
        nextContent += parts[index] ?? '';
        setChatHistory((previous) => previous.map((message) => (
          message.id === messageId
            ? { ...message, content: nextContent }
            : message
        )));
        index += 1;

        if (index < parts.length) {
          assistantStreamTimeoutRef.current = window.setTimeout(step, nextContent.endsWith('\n') ? 70 : 24);
          return;
        }

        assistantStreamTimeoutRef.current = null;
        resolve();
      };

      step();
    });
  }, []);

  const stopAssistantAudio = useCallback(() => {
    window.speechSynthesis?.cancel();
    setCaptionText('Assistant audio stopped.');
  }, []);

  const sendAssistantMessage = useCallback(async (overrideMessage?: string, shouldSpeakReply?: boolean) => {
    if (!user || assistantBusy) {
      return;
    }
    const trimmed = (overrideMessage ?? chatInput).trim();
    if (!trimmed) {
      return;
    }

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    const assistantMessageId = `assistant-${Date.now() + 1}`;
    const pendingAssistantMessage: ChatMessage = {
      id: assistantMessageId,
      role: 'assistant',
      content: 'Thinking…',
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...chatHistory, userMessage];

    setChatHistory([...nextHistory, pendingAssistantMessage]);
    setChatInput('');
    setQuickReply('');
    setVoiceTranscript('');
    setAssistantBusy(true);
    setCaptionText('Uni is preparing a real-time answer.');

    try {
      const reply = await backend.sendChatMessage(trimmed, nextHistory, user.accessibilityMode, {
        currentCourseId: selectedCourseId,
        userId: user.id,
      });
      await streamAssistantReply(assistantMessageId, reply);
      setLastAssistantReply(reply);
      if (shouldSpeakReply ?? shouldUseVoiceAssistant(user.accessibilityMode)) {
        speak(reply, true);
      }
      if (user.accessibilityMode === 'hearing') {
        setCaptionText(reply);
      }
    } catch {
      const fallback = 'Sorry, I could not complete that answer right now. Please try again.';
      setChatHistory((previous) => previous.map((message) => (
        message.id === assistantMessageId
          ? { ...message, content: fallback }
          : message
      )));
      setLastAssistantReply(fallback);
      setCaptionText(fallback);
      if (shouldSpeakReply ?? shouldUseVoiceAssistant(user.accessibilityMode)) {
        speak(fallback, true);
      }
    } finally {
      setAssistantBusy(false);
    }
  }, [assistantBusy, chatHistory, chatInput, selectedCourseId, speak, streamAssistantReply, user]);

  useEffect(() => {
    if (!quickReply) {
      return;
    }
    setChatInput(quickReply);
  }, [quickReply]);

  const startVoiceInput = useCallback(() => {
    if (voiceListening) {
      speechRecognitionRef.current?.stop();
      setVoiceListening(false);
      setVoiceTranscript('');
      setCaptionText('Voice assistant stopped listening.');
      return;
    }

    const speechWindow = window as Window & typeof globalThis & {
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      SpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const RecognitionClass = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!RecognitionClass) {
      const message = 'Voice input is not supported in this browser. Please use Chrome or Edge.';
      setCaptionText(message);
      if (shouldUseVoiceAssistant(user?.accessibilityMode)) {
        speak(message, true);
      }
      return;
    }

    let latestTranscript = '';
    const recognition = new RecognitionClass();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let combined = '';
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        combined += result[0]?.transcript ?? '';
        if (result.isFinal) {
          combined += ' ';
        }
      }
      latestTranscript = combined.trim();
      setVoiceTranscript(latestTranscript);
      setChatInput(latestTranscript);
      setCaptionText(latestTranscript ? `Listening: ${latestTranscript}` : 'Voice assistant listening.');
    };
    recognition.onerror = () => {
      const message = 'Voice input could not understand you. Please try again.';
      setCaptionText(message);
      setVoiceListening(false);
      setVoiceTranscript('');
      if (shouldUseVoiceAssistant(user?.accessibilityMode)) {
        speak(message, true);
      }
    };
    recognition.onend = () => {
      setVoiceListening(false);
      const finalTranscript = latestTranscript.trim();
      if (finalTranscript) {
        void sendAssistantMessage(finalTranscript, true);
      } else {
        setVoiceTranscript('');
      }
    };
    speechRecognitionRef.current = recognition;
    setVoiceListening(true);
    setVoiceTranscript('');
    setCaptionText('Voice assistant listening. Ask your question now.');
    if (shouldUseVoiceAssistant(user?.accessibilityMode)) {
      speak('Voice assistant listening. Ask your question now.', true);
    }
    recognition.start();
  }, [sendAssistantMessage, speak, user?.accessibilityMode, voiceListening]);

  const answerChallenge = useCallback(
    async (answerIndex: number) => {
      if (!dailyChallenge || dailyChallenge.completed || dailyAnswerIndex !== null) {
        return;
      }
      showLoading('Checking your answer...');
      try {
        const result = await backend.completeDailyChallenge(answerIndex);
        setDailyAnswerIndex(answerIndex);
        await refreshCoreData();
        const message = result.correct
          ? `Correct. ${dailyChallenge.explanation}`
          : `Not quite. ${dailyChallenge.explanation}`;
        setCaptionText(message);
        if (user?.accessibilityMode === 'blind') {
          speak(message, true);
        }
      } finally {
        hideLoading();
      }
    },
    [dailyAnswerIndex, dailyChallenge, hideLoading, refreshCoreData, showLoading, speak, user?.accessibilityMode],
  );

  const saveProfile = useCallback(async () => {
    if (!profileName.trim() || !profileEmail.trim()) {
      setFeedbackNotice('Please enter both your name and email.');
      return;
    }
    showLoading('Saving profile...');
    try {
      const nextUser = await updateUserPreferences({ name: profileName.trim(), email: profileEmail.trim() });
      setUser(nextUser);
      setFeedbackNotice('Profile saved successfully.');
    } finally {
      hideLoading();
    }
  }, [hideLoading, profileEmail, profileName, showLoading, updateUserPreferences]);

  const submitFeedback = useCallback(async () => {
    if (!user || !feedbackMessage.trim()) {
      setFeedbackNotice('Please write feedback before submitting.');
      return;
    }
    showLoading('Submitting feedback...');
    try {
      await backend.submitFeedback({
        userId: user.id,
        type: feedbackType,
        message: feedbackMessage.trim(),
        rating: 5,
      });
      setFeedbackMessage('');
      setFeedbackNotice('Thank you. Your feedback has been saved.');
    } finally {
      hideLoading();
    }
  }, [feedbackMessage, feedbackType, hideLoading, showLoading, user]);

  const enrollCourse = useCallback(
    async (courseId: string) => {
      showLoading('Enrolling in course...');
      try {
        const nextCourses = await backend.enrollCourse(courseId);
        setCourses(nextCourses);
        setSelectedCourseId(courseId);
        await refreshCoreData();
        navigate('support', 'courses');
      } finally {
        hideLoading();
      }
    },
    [hideLoading, navigate, refreshCoreData, showLoading],
  );

  const logStudySession = useCallback(async () => {
    if (!selectedCourse) {
      return;
    }
    showLoading('Saving study session...');
    try {
      await backend.updateCourseProgress(selectedCourse.id, Math.min(100, selectedCourse.progress + 10));
      await refreshCoreData();
      setCaptionText(`Progress updated for ${selectedCourse.title}.`);
    } finally {
      hideLoading();
    }
  }, [hideLoading, refreshCoreData, selectedCourse, showLoading]);

  if (!user || !dailyChallenge) {
    return null;
  }

  const quickPrompts = [
    'Teach my current topic like a private tutor',
    'Analyze my weak areas and next best action',
    'Build a 20-minute revision plan',
    'Give me a worked example from my course',
  ];

  const chartTooltipStyle = {
    backgroundColor: '#ffffff',
    border: '1px solid #e9e9da',
    borderRadius: '16px',
    color: '#373830',
  } as const;

  return (
    <div className="min-h-screen bg-surface text-on-surface">
      {user.accessibilityMode === 'blind' ? (
        <div className="fixed left-0 top-0 z-[110] flex w-full items-center justify-between bg-primary px-6 py-2 text-sm font-bold text-white">
          <span className="flex items-center gap-2">
            <MaterialIcon icon="volume_up" className="fill-icon text-sm" />
            {ttsPaused ? 'Screen Reader Paused' : 'Screen Reader Active — move your cursor to hear content'}
          </span>
          <button onClick={() => setReaderPaused(!ttsPaused)} className="rounded-full bg-white/20 px-3 py-1 text-xs">
            {ttsPaused ? 'Resume Reading' : 'Pause Reading'}
          </button>
        </div>
      ) : null}

      {user.accessibilityMode === 'hearing' ? (
        <div aria-live="polite" className="fixed bottom-0 left-0 z-[105] w-full bg-black/90 px-8 py-3 text-center text-base font-medium text-white">
          {captionText}
        </div>
      ) : null}

      {user.accessibilityMode === 'blind' && cursorTip.visible ? (
        <div className="cursor-reader-tip" style={{ left: cursorTip.x, top: cursorTip.y }}>
          {cursorTip.text}
        </div>
      ) : null}

      <aside
        className={`fixed left-0 top-0 z-[90] h-full w-72 rounded-r-[3rem] bg-[#fbfaed] p-6 shadow-2xl transition-transform duration-500 ease-in-out ${isPanelOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex h-full flex-col">
          <div className="mb-8">
            <h2 className="text-lg font-bold text-primary">Accessibility</h2>
            <p className="text-xs text-on-surface-variant">Choose the workspace that matches the learner’s needs.</p>
          </div>
          <nav className="flex flex-col gap-3">
            {(Object.keys(MODE_META) as AccessibilityMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => void setMode(mode)}
                className={`flex w-full items-center gap-4 rounded-2xl p-4 text-left transition-all hover:translate-x-2 hover:bg-surface-container-highest ${user.accessibilityMode === mode ? 'bg-primary text-white' : 'text-on-surface-variant'}`}
                data-speak={`${MODE_META[mode].label} workspace`}
              >
                <MaterialIcon icon={MODE_META[mode].icon} />
                <span className="text-sm font-semibold">{MODE_META[mode].label}</span>
              </button>
            ))}
            <hr className="my-2 border-outline-variant/30" />
            <button onClick={() => void toggleHighContrast()} className="flex w-full items-center gap-4 rounded-2xl p-4 text-left text-on-surface-variant transition-all hover:translate-x-2 hover:bg-surface-container-highest">
              <MaterialIcon icon="contrast" />
              <span className="text-sm font-semibold">High Contrast</span>
            </button>
            <div className="rounded-2xl p-4 text-on-surface-variant transition-all hover:bg-surface-container-highest">
              <div className="flex items-center gap-4">
                <MaterialIcon icon="format_size" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-on-surface">Text Size</div>
                  <div className="text-xs text-on-surface-variant">Use minus and plus to set the reading size.</div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => void adjustFontScale(-1)}
                    disabled={fontScalePercent <= 100}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-outline-variant bg-white text-on-surface transition-transform hover:scale-105 disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label="Decrease text size"
                  >
                    <MaterialIcon icon="remove" className="text-base" />
                  </button>
                  <span className="min-w-[3.25rem] text-center text-sm font-bold text-primary">{fontScalePercent}%</span>
                  <button
                    onClick={() => void adjustFontScale(1)}
                    disabled={fontScalePercent >= 160}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-outline-variant bg-white text-on-surface transition-transform hover:scale-105 disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label="Increase text size"
                  >
                    <MaterialIcon icon="add" className="text-base" />
                  </button>
                </div>
              </div>
            </div>
            <button onClick={() => void clearMode()} className="flex w-full items-center gap-4 rounded-2xl p-4 text-left text-error transition-all hover:translate-x-2 hover:bg-error-container/10">
              <MaterialIcon icon="refresh" />
              <span className="text-sm font-semibold">Reset All</span>
            </button>
          </nav>
          {currentModeMeta ? (
            <div className="mt-6 rounded-2xl bg-primary/10 p-4 text-xs font-semibold text-primary">
              Active workspace: {currentModeMeta.label}
            </div>
          ) : null}
          <div className="mt-auto pt-6 text-center text-xs italic text-outline">Settings stay saved for this learner.</div>
        </div>
        <button
          onClick={() => setIsPanelOpen((previous) => !previous)}
          className="absolute right-[-40px] top-1/2 rounded-r-xl bg-primary p-2 text-white shadow-lg"
          title="Accessibility Settings"
        >
          <MaterialIcon icon="settings_accessibility" />
        </button>
      </aside>

      <header className="fixed left-0 top-0 z-50 w-full bg-[#fefdf1]/90 shadow-sm backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between px-8 py-4">
          <button onClick={() => navigate('home')} className="text-2xl font-bold tracking-tighter text-primary" data-speak="UniLearn Home">
            UniLearn
          </button>
          <nav className="hidden items-center gap-8 md:flex">
            {(['home', 'support', 'community', 'settings'] as Page[]).map((page) => (
              <button
                key={page}
                onClick={() => navigate(page)}
                className={`font-semibold tracking-tight transition-transform hover:scale-105 ${currentPage === page ? 'border-b-4 border-primary pb-1 text-primary' : 'text-on-surface-variant hover:text-primary'}`}
                data-speak={`${PAGE_LABELS[page]} page`}
              >
                {PAGE_LABELS[page]}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-4">
            <button onClick={() => setIsPanelOpen((previous) => !previous)} className="rounded-full p-2 transition-colors hover:bg-surface-container" data-speak="Open accessibility settings">
              <MaterialIcon icon="settings_accessibility" className="text-primary" />
            </button>
            <button onClick={() => navigate('settings')} className="h-10 w-10 overflow-hidden rounded-full bg-primary-container" data-speak="User profile and settings">
              <img src={user.avatar || PROFILE_IMAGE} alt="User profile" className="h-full w-full object-cover" />
            </button>
          </div>
        </div>
      </header>

      <main className={`pt-20 ${user.accessibilityMode === 'blind' ? 'pt-28' : ''}`}>
        {currentPage === 'home' ? (
          <div>
            <section className="bg-sketchbook relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-8 py-24 text-center">
              <div className="absolute left-16 top-24 h-32 w-32 rounded-full bg-primary-container/40 blur-3xl" />
              <div className="absolute bottom-16 right-16 h-48 w-48 rounded-full bg-tertiary-container/40 blur-3xl" />
              <div className="float-anim mb-8">
                <div className="relative">
                  <div className="pulse-ring absolute inset-0 rounded-full bg-primary-container" />
                  <div className="relative z-10 flex h-24 w-24 items-center justify-center rounded-full bg-white shadow-2xl">
                    <MaterialIcon icon="smart_toy" className="fill-icon text-5xl text-primary" />
                  </div>
                </div>
              </div>
              <h1 className="mb-6 max-w-5xl text-5xl font-extrabold leading-tight tracking-tighter text-on-surface md:text-7xl" data-speak="Inclusive learning workspaces for every learner">
                Inclusive learning workspaces for every learner.
              </h1>
              <p className="mb-10 max-w-3xl text-lg font-medium leading-relaxed text-on-surface-variant md:text-xl" data-speak="Choose the support workspace that matches the learner's needs. Each workspace opens courses, resources, analytics, and stronger AI help in one clear page.">
                Choose a support workspace and UniLearn opens one clear page with current courses, accessible resources, progress analytics, learning help, and a stronger AI assistant.
              </p>
              <div className="flex flex-wrap justify-center gap-4">
                <button onClick={() => navigate('support')} className="h-14 rounded-full bg-gradient-to-br from-primary to-primary-container px-10 text-lg font-bold text-white shadow-lg transition-transform hover:scale-105" data-speak="Open support workspace">
                  Open Workspace
                </button>
                <button onClick={() => document.getElementById('workspace-choices')?.scrollIntoView({ behavior: 'smooth' })} className="h-14 rounded-full border-2 border-outline-variant bg-white px-10 text-lg font-bold text-on-surface shadow-sm transition-transform hover:scale-105" data-speak="Choose accessibility workspace">
                  Choose Support Mode
                </button>
                <button onClick={() => navigate('community')} className="h-14 rounded-full border-2 border-primary/20 bg-primary/5 px-10 text-lg font-bold text-primary shadow-sm transition-transform hover:scale-105" data-speak="Open community and family support page">
                  Community Support
                </button>
              </div>
            </section>

            <section id="workspace-choices" className="mx-auto max-w-[1440px] px-8 py-24">
              <div className="mb-14 text-center">
                <span className="mb-4 inline-block rounded-full bg-secondary-container px-4 py-2 text-xs font-black uppercase tracking-widest text-on-secondary-container">Support Workspaces</span>
                <h2 className="text-4xl font-extrabold tracking-tighter text-on-surface md:text-5xl">Choose the right learning workspace</h2>
                <p className="mt-4 text-lg font-medium text-on-surface-variant">Each choice opens the same learning system, but organized for different access needs.</p>
              </div>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-6">
                {(Object.keys(MODE_META) as AccessibilityMode[]).map((mode, index) => {
                  const meta = MODE_META[mode];
                  const spanClass = index < 3 ? 'md:col-span-2' : 'md:col-span-3';
                  return (
                    <button
                      key={mode}
                      onClick={() => void setMode(mode)}
                      className={`demo-card ${spanClass} ${meta.cardClass} relative flex flex-col justify-between overflow-hidden rounded-xl p-8 text-left`}
                      data-speak={`${meta.label} workspace`}
                    >
                      <div className="absolute right-[-10%] top-[-5%] opacity-10">
                        <MaterialIcon icon={meta.icon} className="fill-icon text-[150px]" />
                      </div>
                      <div>
                        <div className={`mb-6 flex h-14 w-14 items-center justify-center rounded-full ${meta.iconWrapClass}`}>
                          <MaterialIcon icon={meta.icon} className="text-3xl" />
                        </div>
                        <h3 className={`mb-4 text-2xl font-bold ${meta.textClass}`}>{meta.label}</h3>
                        <p className={`text-sm font-medium leading-relaxed ${meta.textClass}/80`}>{meta.shortDescription}</p>
                      </div>
                      <span className={`mt-8 flex items-center gap-2 font-bold ${meta.textClass}`}>
                        Open Workspace <MaterialIcon icon="chevron_right" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        ) : null}

        {currentPage === 'support' ? (
          <div className="pb-32">
            <div className="mx-auto max-w-[1440px] px-4 py-8 md:px-8">
              <section className="mb-8 rounded-[2rem] bg-surface-container-low p-6 shadow-sm md:p-8">
                <div className="grid gap-6 md:grid-cols-[1.3fr_0.9fr] md:items-center">
                  <div>
                    <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-primary/10 px-4 py-2 text-xs font-bold uppercase tracking-widest text-primary">
                      <MaterialIcon icon={currentModeMeta?.icon ?? 'school'} className="text-base" />
                      {currentModeMeta?.label ?? 'General Learning Workspace'}
                    </div>
                    <h1 className="max-w-3xl text-4xl font-extrabold tracking-tight text-on-surface md:text-5xl" data-speak={currentModeMeta?.workspaceTitle ?? 'Adaptive Learning Workspace'}>
                      {currentModeMeta?.workspaceTitle ?? 'Adaptive Learning Workspace'}
                    </h1>
                    <p className="mt-4 max-w-3xl text-lg font-medium leading-relaxed text-on-surface-variant" data-speak={currentModeMeta?.workspaceDescription ?? 'Your courses, resources, progress, and AI support are all available on one page.'}>
                      {currentModeMeta?.workspaceDescription ?? 'Your courses, resources, progress, and AI support are all available on one page.'}
                    </p>
                    <div className="mt-6 flex flex-wrap gap-3">
                      {(currentModeMeta?.tools ?? ['Current courses', 'Resources', 'Progress analytics', 'Smarter AI support']).map((tool) => (
                        <span key={tool} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-on-surface shadow-sm">
                          {tool}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-[2rem] bg-surface-container-lowest p-6 shadow-sm">
                    <div className="mb-4 flex items-center gap-3">
                      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-white shadow-lg">
                        <MaterialIcon icon="analytics" className="fill-icon text-3xl" />
                      </div>
                      <div>
                        <div className="font-bold text-on-surface">Student Snapshot</div>
                        <div className="text-sm text-on-surface-variant">A clearer overview before starting the lesson.</div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-2xl bg-primary/10 p-4">
                        <div className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Points</div>
                        <div className="mt-2 text-2xl font-extrabold text-primary">{user.points.toLocaleString()}</div>
                      </div>
                      <div className="rounded-2xl bg-tertiary-container/50 p-4">
                        <div className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Streak</div>
                        <div className="mt-2 text-2xl font-extrabold text-tertiary">{user.streak} days</div>
                      </div>
                      <div className="rounded-2xl bg-secondary-container/70 p-4">
                        <div className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Avg Score</div>
                        <div className="mt-2 text-2xl font-extrabold text-secondary">{averageScore}%</div>
                      </div>
                      <div className="rounded-2xl bg-surface-container-high p-4">
                        <div className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Consistency</div>
                        <div className="mt-2 text-2xl font-extrabold text-on-surface">{insights?.studyConsistency ?? 0}%</div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <div className="card-scrollbar sticky top-20 z-30 mb-8 overflow-x-auto rounded-full bg-white/85 p-2 shadow-lg backdrop-blur md:top-24">
                <div className="flex min-w-max gap-2">
                  {(Object.keys(SECTION_LABELS) as SupportSection[]).map((section) => (
                    <button
                      key={section}
                      onClick={() => scrollToSupportSection(section)}
                      className={`rounded-full px-5 py-3 text-sm font-bold transition-colors ${activeSection === section ? 'bg-primary text-white' : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high'}`}
                      data-speak={`${SECTION_LABELS[section]} section`}
                    >
                      {SECTION_LABELS[section]}
                    </button>
                  ))}
                </div>
              </div>

              <section ref={coursesSectionRef} className="mb-8 scroll-mt-36 rounded-[2rem] bg-surface-container-lowest p-6 shadow-sm md:p-8">
                <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                  <div>
                    <span className="text-xs font-black uppercase tracking-widest text-primary">Current Learning</span>
                    <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-on-surface">Courses, lesson progress, and practice</h2>
                    <p className="mt-2 text-on-surface-variant">When a support mode is selected, this section becomes the main starting place for the learner.</p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button onClick={logStudySession} className="rounded-full bg-primary px-5 py-3 text-sm font-bold text-white shadow-md transition-transform hover:scale-105" data-speak="Save 10 minute study session">
                      Save 10-Min Session
                    </button>
                    <button onClick={() => scrollToSupportSection('assistant')} className="rounded-full border border-outline-variant bg-white px-5 py-3 text-sm font-bold text-on-surface transition-transform hover:scale-105" data-speak="Open AI assistant section">
                      Ask Uni for Help
                    </button>
                  </div>
                </div>

                <div className="mb-5 flex gap-3 overflow-x-auto pb-2 card-scrollbar">
                  {activeCourses.map((course) => (
                    <button
                      key={course.id}
                      onClick={() => setSelectedCourseId(course.id)}
                      className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition-colors ${selectedCourseId === course.id ? 'bg-primary text-white' : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high'}`}
                      data-speak={`${course.title}, ${course.progress} percent complete`}
                    >
                      {course.title}
                    </button>
                  ))}
                </div>

                {selectedCourse ? (
                  <div className="grid gap-6 md:grid-cols-[1.2fr_0.8fr]">
                    <div className="rounded-[1.75rem] bg-surface-container-low p-6">
                      <div className="mb-4 flex items-start gap-4">
                        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-container text-primary shadow-sm">
                          <MaterialIcon icon={selectedCourse.icon} className="fill-icon text-3xl" />
                        </div>
                        <div className="flex-1">
                          <div className="text-xs font-black uppercase tracking-widest text-on-surface-variant">{selectedCourse.subject}</div>
                          <h3 className="mt-1 text-2xl font-bold text-on-surface">{selectedCourse.title}</h3>
                          <p className="mt-2 text-sm text-on-surface-variant">{selectedCourse.description}</p>
                        </div>
                      </div>

                      <div className="mb-5 h-3 rounded-full bg-surface-container-highest">
                        <div className="h-3 rounded-full bg-gradient-to-r from-primary to-primary-container" style={{ width: `${selectedCourse.progress}%` }} />
                      </div>

                      <div className="grid gap-4 md:grid-cols-2">
                        {selectedCourse.modules.map((module) => (
                          <div key={module.id} className="rounded-2xl bg-white p-4 shadow-sm">
                            <div className="mb-2 flex items-center justify-between gap-3">
                              <div className="font-bold text-on-surface">{module.title}</div>
                              <span className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-widest ${module.completed ? 'bg-tertiary-container text-on-tertiary-container' : 'bg-surface-container-high text-on-surface-variant'}`}>
                                {module.completed ? 'Completed' : 'In progress'}
                              </span>
                            </div>
                            <p className="text-sm text-on-surface-variant">{module.description}</p>
                            <ul className="mt-3 space-y-2 text-sm text-on-surface-variant">
                              {module.keyPoints.slice(0, 2).map((point) => (
                                <li key={point} className="flex items-start gap-2">
                                  <span className="mt-1 h-2 w-2 rounded-full bg-primary" />
                                  <span>{point}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>

                      <div className="mt-6 rounded-2xl bg-white p-5 shadow-sm">
                        <div className="mb-3 flex items-center gap-3">
                          <button onClick={() => currentQuestion && speak(currentQuestion.question, true)} className="rounded-full bg-primary/10 p-3 text-primary transition-transform hover:scale-110" data-speak="Read current question aloud">
                            <MaterialIcon icon="volume_up" className="fill-icon" />
                          </button>
                          <div>
                            <div className="text-xs font-black uppercase tracking-widest text-on-surface-variant">Adaptive Quiz</div>
                            <h4 className="text-xl font-bold text-on-surface">{currentQuestion?.question ?? 'Select an enrolled course with practice questions'}</h4>
                          </div>
                        </div>

                        {quizResult ? (
                          <div className={`mb-4 rounded-2xl p-4 text-sm font-semibold ${quizResult.passed ? 'bg-tertiary-container text-on-tertiary-container' : 'bg-error-container/20 text-error'}`}>
                            Quiz complete — {quizResult.score}% score ({correctCount}/{quizResult.total} correct)
                          </div>
                        ) : null}

                        <div className="grid gap-3">
                          {currentQuestion && currentQuiz ? (
                            currentQuestion.options.map((option, index) => {
                              const answered = currentAnswer !== undefined;
                              const isChosen = currentAnswer === index;
                              const isCorrect = index === currentQuestion.correctAnswer;
                              const className = !answered
                                ? 'bg-surface-container-low hover:bg-surface-container-high'
                                : isChosen && isCorrect
                                  ? 'border-2 border-primary bg-primary-container/20'
                                  : isChosen
                                    ? 'border-2 border-error/20 bg-error-container/10'
                                    : isCorrect
                                      ? 'border-2 border-primary bg-primary-container/20'
                                      : 'bg-surface-container-low opacity-70';
                              return (
                                <button
                                  key={option}
                                  onClick={() => answerQuiz(index)}
                                  disabled={answered}
                                  className={`flex items-center gap-4 rounded-2xl p-4 text-left transition-all ${className}`}
                                  data-speak={`Option ${String.fromCharCode(65 + index)}: ${option}`}
                                >
                                  <span className={`flex h-10 w-10 items-center justify-center rounded-full font-bold ${isChosen || (answered && isCorrect) ? 'bg-primary text-white' : 'bg-white text-on-surface-variant'}`}>
                                    {String.fromCharCode(65 + index)}
                                  </span>
                                  <span className="flex-1 font-medium text-on-surface">{option}</span>
                                  {answered && isChosen && isCorrect ? <MaterialIcon icon="check_circle" className="fill-icon text-primary" /> : null}
                                  {answered && isChosen && !isCorrect ? <MaterialIcon icon="cancel" className="fill-icon text-error-dim" /> : null}
                                </button>
                              );
                            })
                          ) : (
                            <div className="rounded-2xl bg-primary/10 p-4 text-sm text-on-surface-variant">
                              This course currently focuses on lessons and resources. Enroll in more courses below to open more practice.
                            </div>
                          )}
                        </div>

                        {currentQuestion && currentAnswer !== undefined ? (
                          <div className="mt-4 rounded-2xl border-l-8 border-tertiary bg-tertiary-container/30 p-5">
                            <div className="mb-2 flex items-center gap-2 font-bold text-tertiary">
                              <MaterialIcon icon="lightbulb" /> Explanation
                            </div>
                            <p className="text-sm leading-relaxed text-on-surface-variant">{currentQuestion.explanation}</p>
                          </div>
                        ) : null}

                        <div className="mt-5 flex items-center justify-between gap-3">
                          <button onClick={prevQuestion} className="flex items-center gap-2 font-bold text-on-surface-variant transition-colors hover:text-primary" data-speak="Previous question">
                            <MaterialIcon icon="arrow_back" /> Previous
                          </button>
                          <button onClick={() => void nextQuestion()} className="rounded-full bg-gradient-to-br from-primary to-primary-container px-6 py-3 font-bold text-white shadow-lg transition-transform hover:scale-105" data-speak="Next question or finish quiz">
                            {quizSubmitted ? 'Restart Quiz' : quizIndex === (currentQuiz?.questions.length ?? 1) - 1 ? 'Finish Quiz' : 'Next Question'}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="rounded-[1.75rem] bg-surface-container-low p-5">
                        <div className="mb-4 flex items-center gap-3">
                          <MaterialIcon icon="auto_graph" className="text-primary" />
                          <div>
                            <h4 className="font-bold text-on-surface">Current course snapshot</h4>
                            <p className="text-sm text-on-surface-variant">Clearer learning details for this workspace.</p>
                          </div>
                        </div>
                        <div className="space-y-3 text-sm">
                          <div className="flex justify-between"><span className="text-on-surface-variant">Progress</span><span className="font-bold text-primary">{selectedCourse.progress}%</span></div>
                          <div className="flex justify-between"><span className="text-on-surface-variant">Difficulty</span><span className="font-bold text-on-surface">{selectedCourse.difficulty}</span></div>
                          <div className="flex justify-between"><span className="text-on-surface-variant">Estimated hours</span><span className="font-bold text-on-surface">{selectedCourse.estimatedHours}h</span></div>
                          <div className="flex justify-between"><span className="text-on-surface-variant">Modules complete</span><span className="font-bold text-tertiary">{selectedCourse.modules.filter((module) => module.completed).length}/{selectedCourse.modules.length}</span></div>
                        </div>
                      </div>

                      <div className="rounded-[1.75rem] bg-surface-container-highest p-5">
                        <h4 className="mb-4 font-bold text-on-surface">Live learning help</h4>
                        <div className="space-y-3 text-sm text-on-surface-variant">
                          <p><strong className="text-on-surface">Hint support:</strong> {aiHint}</p>
                          <p><strong className="text-on-surface">Best next move:</strong> Review one resource, then take one quiz question.</p>
                        </div>
                        <button onClick={() => void getAIHint()} className="mt-4 w-full rounded-xl bg-primary py-3 text-sm font-bold text-white transition-transform hover:scale-105" data-speak="Get an AI hint">
                          Get Stronger Hint
                        </button>
                      </div>

                      <div className="rounded-[1.75rem] bg-surface-container-low p-5">
                        <h4 className="mb-4 font-bold text-on-surface">More courses to add</h4>
                        <div className="space-y-3">
                          {availableCourses.slice(0, 3).map((course) => (
                            <div key={course.id} className="rounded-2xl bg-white p-4 shadow-sm">
                              <div className="font-bold text-on-surface">{course.title}</div>
                              <p className="mt-1 text-sm text-on-surface-variant">{course.description}</p>
                              <button onClick={() => void enrollCourse(course.id)} className="mt-3 rounded-full bg-primary/10 px-4 py-2 text-sm font-bold text-primary transition-colors hover:bg-primary/20" data-speak={`Enroll in ${course.title}`}>
                                Enroll
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}
              </section>

              <section ref={resourcesSectionRef} className="mb-8 scroll-mt-36 rounded-[2rem] bg-surface-container-lowest p-6 shadow-sm md:p-8">
                <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                  <div>
                    <span className="text-xs font-black uppercase tracking-widest text-primary">Accessible Library</span>
                    <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-on-surface">Learning resources with better access notes</h2>
                    <p className="mt-2 text-on-surface-variant">Search within the learner’s current course library and related materials.</p>
                  </div>
                  <div className="w-full md:max-w-sm">
                    <input
                      value={resourceSearch}
                      onChange={(event) => setResourceSearch(event.target.value)}
                      placeholder="Search resources, videos, worksheets..."
                      className="w-full rounded-2xl bg-surface-container-low px-5 py-4 text-sm font-medium outline-none focus:ring-2 focus:ring-primary/30"
                      data-speak="Search learning resources"
                    />
                  </div>
                </div>

                {featuredCaptionedVideos.length > 0 ? (
                  <div className="mb-6 rounded-[1.75rem] bg-primary/5 p-5">
                    <div className="mb-4 flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-white shadow-sm">
                        <MaterialIcon icon="subtitles" className="fill-icon text-2xl" />
                      </div>
                      <div>
                        <h3 className="font-bold text-on-surface">Captioned video library</h3>
                        <p className="text-sm text-on-surface-variant">Selected for hearing and speech disability support with captions, transcripts, and replay-friendly pacing.</p>
                      </div>
                    </div>
                    <div className="grid gap-4 md:grid-cols-3">
                      {featuredCaptionedVideos.map((resource) => (
                        <a
                          key={`featured-${resource.id}`}
                          href={resource.url}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-[1.5rem] bg-white p-5 shadow-sm transition-all hover:-translate-y-1 hover:shadow-md"
                          data-speak={`${resource.title}. Captioned video resource. ${resource.description}`}
                        >
                          <div className="mb-3 flex items-center justify-between gap-3">
                            <span className="rounded-full bg-secondary-container px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-on-secondary-container">
                              Captioned video
                            </span>
                            <span className="text-xs font-semibold text-on-surface-variant">{resource.duration ?? 'Open'}</span>
                          </div>
                          <div className="font-bold text-on-surface">{resource.title}</div>
                          <p className="mt-2 text-sm text-on-surface-variant">{resource.description}</p>
                          <div className="mt-3 flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-widest">
                            <span className="rounded-full bg-primary/10 px-3 py-1 text-primary">Captions</span>
                            <span className="rounded-full bg-tertiary-container px-3 py-1 text-on-tertiary-container">Transcript</span>
                            <span className="rounded-full bg-surface-container-high px-3 py-1 text-on-surface">Replay friendly</span>
                          </div>
                          <p className="mt-3 text-xs font-semibold text-primary">{resource.accessibleNote ?? 'Caption and transcript support available.'}</p>
                        </a>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="grid gap-4 md:grid-cols-3">
                  {currentResources.slice(0, 9).map((resource) => (
                    <a
                      key={resource.id}
                      href={resource.url}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-[1.5rem] bg-surface-container-low p-5 transition-all hover:-translate-y-1 hover:shadow-md"
                      data-speak={`${resource.title}. ${resource.description}`}
                    >
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <span className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-widest ${RESOURCE_PILL[resource.type]}`}>
                          {resource.type}
                        </span>
                        <span className="text-xs font-semibold text-on-surface-variant">{resource.duration ?? 'Open'}</span>
                      </div>
                      <div className="font-bold text-on-surface">{resource.title}</div>
                      <p className="mt-2 text-sm text-on-surface-variant">{resource.description}</p>
                      {resource.type === 'video' && (user.accessibilityMode === 'hearing' || user.accessibilityMode === 'speech') ? (
                        <div className="mt-3 flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-widest">
                          <span className="rounded-full bg-secondary-container px-3 py-1 text-on-secondary-container">Captions</span>
                          <span className="rounded-full bg-surface-container-high px-3 py-1 text-on-surface">Transcript</span>
                        </div>
                      ) : null}
                      <p className="mt-3 text-xs font-semibold text-primary">{resource.accessibleNote ?? 'Accessible resource available.'}</p>
                    </a>
                  ))}
                </div>
              </section>

              <section ref={progressSectionRef} className="mb-8 scroll-mt-36 rounded-[2rem] bg-surface-container-lowest p-6 shadow-sm md:p-8">
                <div className="mb-6">
                  <span className="text-xs font-black uppercase tracking-widest text-primary">Analytical Progress</span>
                  <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-on-surface">Student analytics that actually explain progress</h2>
                  <p className="mt-2 text-on-surface-variant">This view shows score trends, time trends, subject strengths, risk areas, and recommended next actions.</p>
                </div>

                <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-4">
                  <StatCard title="Weekly Study Hours" value={`${insights?.weeklyStudyHours ?? 0}h`} accent="text-primary" subtitle={`${hoursDelta >= 0 ? '+' : ''}${hoursDelta}h vs last week`} />
                  <StatCard title="Weekly Average Score" value={`${insights?.weeklyAverageScore ?? 0}%`} accent="text-tertiary" subtitle={`${scoreDelta >= 0 ? '+' : ''}${scoreDelta}% vs last week`} />
                  <StatCard title="Strongest Subject" value={insights?.strongestSubject ?? '—'} accent="text-secondary" subtitle="Top-performing area" />
                  <StatCard title="Needs Support" value={insights?.focusSubject ?? '—'} accent="text-on-surface" subtitle="Best subject to review next" />
                </div>

                <div className="grid gap-6 md:grid-cols-2">
                  <div className="rounded-[1.75rem] bg-surface-container-low p-5">
                    <div className="mb-4 flex items-center gap-3">
                      <MaterialIcon icon="show_chart" className="text-primary" />
                      <div>
                        <h3 className="font-bold text-on-surface">Score and study trend</h3>
                        <p className="text-sm text-on-surface-variant">Track study time and scores together.</p>
                      </div>
                    </div>
                    <div className="h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={weeklyChartData}>
                          <defs>
                            <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#006aa2" stopOpacity={0.35} />
                              <stop offset="95%" stopColor="#006aa2" stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid stroke="#d9d9cd" strokeDasharray="3 3" />
                          <XAxis dataKey="label" tick={{ fill: '#64655c', fontSize: 12 }} />
                          <YAxis tick={{ fill: '#64655c', fontSize: 12 }} />
                          <Tooltip contentStyle={chartTooltipStyle} />
                          <Area type="monotone" dataKey="score" stroke="#006aa2" fill="url(#scoreFill)" strokeWidth={3} />
                          <Area type="monotone" dataKey="hours" stroke="#2e7238" fillOpacity={0} strokeWidth={2} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="rounded-[1.75rem] bg-surface-container-low p-5">
                    <div className="mb-4 flex items-center gap-3">
                      <MaterialIcon icon="bar_chart" className="text-primary" />
                      <div>
                        <h3 className="font-bold text-on-surface">Subject performance</h3>
                        <p className="text-sm text-on-surface-variant">Average score by subject from real learner activity.</p>
                      </div>
                    </div>
                    <div className="h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={subjectPerformanceData} layout="vertical" margin={{ left: 12, right: 8 }}>
                          <CartesianGrid stroke="#d9d9cd" strokeDasharray="3 3" />
                          <XAxis type="number" tick={{ fill: '#64655c', fontSize: 12 }} />
                          <YAxis type="category" dataKey="subject" width={110} tick={{ fill: '#64655c', fontSize: 12 }} />
                          <Tooltip contentStyle={chartTooltipStyle} />
                          <Bar dataKey="averageScore" fill="#54a7e7" radius={[0, 10, 10, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                <div className="mt-6 grid gap-6 md:grid-cols-[1fr_1fr]">
                  <div className="rounded-[1.75rem] bg-surface-container-high p-5">
                    <h3 className="mb-4 font-bold text-on-surface">Recommendations from analytics</h3>
                    <div className="space-y-3">
                      {(insights?.recommendations ?? []).map((recommendation) => (
                        <div key={recommendation} className="rounded-2xl bg-white p-4 text-sm text-on-surface-variant shadow-sm">
                          {recommendation}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-[1.75rem] bg-surface-container-high p-5">
                    <h3 className="mb-4 font-bold text-on-surface">Recent learner activity</h3>
                    <div className="space-y-3">
                      {recentProgress.map((entry) => (
                        <div key={`${entry.date}-${entry.activity}`} className="rounded-2xl bg-white p-4 shadow-sm">
                          <div className="flex items-center justify-between gap-3">
                            <div className="font-semibold text-on-surface">{entry.activity}</div>
                            <div className="text-xs text-on-surface-variant">{new Date(entry.date).toLocaleDateString()}</div>
                          </div>
                          <div className="mt-1 text-sm text-on-surface-variant">{entry.subject} • {entry.hoursStudied}h studied • Score {entry.score}%</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </section>

              <section ref={helpSectionRef} className="mb-8 scroll-mt-36 rounded-[2rem] bg-surface-container-lowest p-6 shadow-sm md:p-8">
                <div className="mb-6">
                  <span className="text-xs font-black uppercase tracking-widest text-primary">Learning Help</span>
                  <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-on-surface">Daily support, challenge help, and accessible guidance</h2>
                  <p className="mt-2 text-on-surface-variant">Each workspace keeps learning help visible instead of hiding it in another page.</p>
                </div>

                <div className="grid gap-6 md:grid-cols-[1fr_1fr]">
                  <div className="rounded-[1.75rem] bg-gradient-to-br from-primary to-primary-dim p-6 text-white">
                    <div className="mb-4 flex items-center gap-3">
                      <MaterialIcon icon="tips_and_updates" className="fill-icon text-3xl" />
                      <div>
                        <h3 className="font-bold">Daily Challenge</h3>
                        <p className="text-sm text-white/75">Answer and save a small progress boost.</p>
                      </div>
                    </div>
                    <p className="mb-4 text-sm font-medium">{dailyChallenge.question}</p>
                    <div className="space-y-2">
                      {dailyChallenge.options.map((option, index) => {
                        const isSelected = dailyAnswerIndex === index;
                        const isCorrect = index === dailyChallenge.correctAnswer;
                        return (
                          <button
                            key={option}
                            onClick={() => void answerChallenge(index)}
                            disabled={dailyAnswerIndex !== null || dailyChallenge.completed}
                            className={`w-full rounded-xl px-4 py-3 text-left text-sm font-semibold transition-colors ${isSelected && isCorrect ? 'bg-tertiary-container text-on-tertiary-container' : isSelected ? 'bg-error-container/20 text-white' : 'bg-white/15 hover:bg-white/25'}`}
                            data-speak={`Option ${String.fromCharCode(65 + index)}: ${option}`}
                          >
                            {String.fromCharCode(65 + index)}. {option}
                          </button>
                        );
                      })}
                    </div>
                    {dailyAnswerIndex !== null || dailyChallenge.completed ? (
                      <div className="mt-4 rounded-2xl bg-white/10 p-4 text-sm">
                        {dailyChallenge.explanation}
                      </div>
                    ) : null}
                  </div>

                  <div className="rounded-[1.75rem] bg-surface-container-low p-6">
                    <div className="mb-4 flex items-center gap-3">
                      <MaterialIcon icon={currentModeMeta?.icon ?? 'school'} className="text-primary" />
                      <div>
                        <h3 className="font-bold text-on-surface">Workspace guidance</h3>
                        <p className="text-sm text-on-surface-variant">Visible changes in each support category.</p>
                      </div>
                    </div>
                    <div className="space-y-3 text-sm text-on-surface-variant">
                      {(currentModeMeta?.tools ?? ['Current learning in one place', 'More accessible resources', 'Analytical progress', 'Stronger AI support']).map((tool) => (
                        <div key={tool} className="rounded-2xl bg-white p-4 shadow-sm">
                          {tool}
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 rounded-2xl bg-white p-4 shadow-sm">
                      <div className="mb-2 font-bold text-on-surface">Recommended next action</div>
                      <p className="text-sm text-on-surface-variant">
                        {insights?.recommendations[0] ?? 'Continue with one lesson, one resource, and one question.'}
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              <section ref={assistantSectionRef} className="scroll-mt-36 rounded-[2rem] bg-surface-container-lowest p-6 shadow-sm md:p-8">
                <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <span className="text-xs font-black uppercase tracking-widest text-primary">Real-Time AI Assistant</span>
                    <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-on-surface">Uni — live help for lessons, analytics, resources, and voice-first study</h2>
                    <p className="mt-2 text-on-surface-variant">Uni now answers in a streamed real-time style, supports voice questions, and speaks responses for visually impaired learners.</p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button onClick={startVoiceInput} className="flex items-center gap-3 rounded-full bg-primary px-6 py-3 font-bold text-white shadow-lg transition-transform hover:scale-105" data-speak="Start or stop voice assistant">
                      <MaterialIcon icon={voiceListening ? 'mic_off' : 'mic'} className="fill-icon" />
                      {voiceListening ? 'Stop Listening' : 'Start Voice Assistant'}
                    </button>
                    <button onClick={() => lastAssistantReply && speak(lastAssistantReply, true)} disabled={!lastAssistantReply} className="rounded-full border border-outline-variant bg-white px-5 py-3 text-sm font-bold text-on-surface transition-transform hover:scale-105 disabled:cursor-not-allowed disabled:opacity-50" data-speak="Repeat the last assistant reply">
                      Repeat Reply
                    </button>
                    <button onClick={stopAssistantAudio} className="rounded-full border border-outline-variant bg-white px-5 py-3 text-sm font-bold text-on-surface transition-transform hover:scale-105" data-speak="Stop assistant audio">
                      Stop Audio
                    </button>
                  </div>
                </div>

                {currentModeMeta ? (
                  <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-primary/10 px-4 py-2 text-xs font-bold text-primary">
                    <MaterialIcon icon="accessibility_new" className="text-base" />
                    {currentModeMeta.label} workspace — responses are adapted
                  </div>
                ) : null}

                {voiceListening || voiceTranscript ? (
                  <div className="mb-4 rounded-[1.5rem] bg-primary/10 p-4 text-sm font-semibold text-primary">
                    <div className="mb-1 flex items-center gap-2">
                      <MaterialIcon icon="graphic_eq" className="text-base" />
                      {voiceListening ? 'Voice transcript is updating live' : 'Voice transcript ready'}
                    </div>
                    <div className="text-on-primary-container">{voiceTranscript || 'Listening for your question...'}</div>
                  </div>
                ) : null}

                <div ref={chatLogRef} role="log" aria-live="polite" aria-relevant="additions text" className="mb-4 card-scrollbar max-h-[420px] min-h-[340px] space-y-4 overflow-y-auto rounded-[1.75rem] bg-surface-container-low p-6">
                  {chatHistory.length === 0 ? (
                    <div className="flex gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary">
                        <MaterialIcon icon="smart_toy" className="fill-icon text-sm text-white" />
                      </div>
                      <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white px-4 py-3">
                        <p className="text-sm font-medium text-on-surface">
                          Hello! I’m Uni, your course-aware AI study copilot. I can teach topics step by step, analyze your weak areas, build revision plans, recommend the best resources, generate worked examples, quiz you, and use your current course and progress context in every answer.
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {chatHistory.map((message) => (
                    <div key={message.id} className={`flex gap-3 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}>
                      <div className={`flex h-8 w-8 items-center justify-center rounded-full ${message.role === 'assistant' ? 'bg-primary' : 'bg-secondary-container'}`}>
                        <MaterialIcon icon={message.role === 'assistant' ? 'smart_toy' : 'person'} className={`text-sm ${message.role === 'assistant' ? 'fill-icon text-white' : 'text-on-secondary-container'}`} />
                      </div>
                      <div className={`max-w-[85%] rounded-2xl px-4 py-3 ${message.role === 'assistant' ? 'rounded-tl-sm bg-surface-container-high' : 'rounded-tr-sm bg-primary/10'}`}>
                        <p className="whitespace-pre-wrap text-sm font-medium text-on-surface">{message.content}</p>
                      </div>
                    </div>
                  ))}

                  {assistantBusy ? (
                    <div className="flex gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary">
                        <MaterialIcon icon="smart_toy" className="fill-icon text-sm text-white" />
                      </div>
                      <div className="rounded-2xl rounded-tl-sm bg-white px-4 py-3 text-sm font-medium text-on-surface-variant">
                        Uni is analyzing your lesson context, progress patterns, and best next action…
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="mb-4 flex flex-wrap gap-2">
                  {quickPrompts.map((prompt) => (
                    <button key={prompt} onClick={() => setQuickReply(prompt)} className="rounded-full bg-surface-container-low px-4 py-2 text-xs font-bold text-on-surface-variant transition-colors hover:bg-surface-container-high">
                      {prompt}
                    </button>
                  ))}
                  {user.accessibilityMode === 'speech' ? (
                    <>
                      <button onClick={() => setQuickReply('Explain more')} className="rounded-full bg-tertiary-container px-4 py-2 text-xs font-bold text-on-tertiary-container">Explain more</button>
                      <button onClick={() => setQuickReply('Give example')} className="rounded-full bg-tertiary-container px-4 py-2 text-xs font-bold text-on-tertiary-container">Give example</button>
                      <button onClick={() => setQuickReply('Show resources')} className="rounded-full bg-tertiary-container px-4 py-2 text-xs font-bold text-on-tertiary-container">Show resources</button>
                    </>
                  ) : null}
                </div>

                <div className="speech-support-target flex gap-3">
                  <input
                    value={chatInput}
                    onChange={(event) => setChatInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !assistantBusy) {
                        void sendAssistantMessage();
                      }
                    }}
                    placeholder="Ask Uni about your course, progress, study plan, or resources..."
                    className="flex-1 rounded-2xl bg-surface-container-low px-5 py-4 text-sm font-medium text-on-surface outline-none focus:ring-2 focus:ring-primary/30"
                    data-speak="Type your question for Uni"
                    aria-label="Ask Uni a question"
                    disabled={assistantBusy}
                  />
                  <button onClick={() => void sendAssistantMessage()} disabled={assistantBusy} className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-white shadow-md transition-transform hover:scale-105 disabled:cursor-not-allowed disabled:opacity-60" data-speak="Send message to Uni">
                    <MaterialIcon icon={assistantBusy ? 'hourglass_top' : 'send'} className="fill-icon" />
                  </button>
                </div>
              </section>
            </div>
          </div>
        ) : null}

        {currentPage === 'community' ? (
          <div className="pb-32">
            <div className="mx-auto max-w-[1440px] px-4 py-8 md:px-8">
              <section className="mb-8 rounded-[2rem] bg-surface-container-low p-6 shadow-sm md:p-8">
                <div className="grid gap-6 md:grid-cols-[1.15fr_0.85fr] md:items-center">
                  <div>
                    <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-primary/10 px-4 py-2 text-xs font-bold uppercase tracking-widest text-primary">
                      <MaterialIcon icon="groups" className="text-base" />
                      Community & Family Support
                    </div>
                    <h1 className="max-w-3xl text-4xl font-extrabold tracking-tight text-on-surface md:text-5xl" data-speak="UniLearn community support page">
                      Support. Connect. Belong.
                    </h1>
                    <p className="mt-4 max-w-3xl text-lg font-medium leading-relaxed text-on-surface-variant" data-speak="Find trusted NGOs, family workshops, and wellbeing support.">
                      Trusted NGOs, family workshops, and simple wellbeing support — all in one place.
                    </p>
                    <div className="mt-6 flex flex-wrap gap-3">
                      <button onClick={() => navigate('support', 'resources')} className="rounded-full bg-primary px-6 py-3 text-sm font-bold text-white shadow-md transition-transform hover:scale-105" data-speak="Open support workspace resources">
                        Open Learning Support
                      </button>
                      <button onClick={() => navigate('support', 'assistant')} className="rounded-full border border-outline-variant bg-white px-6 py-3 text-sm font-bold text-on-surface transition-transform hover:scale-105" data-speak="Ask Uni for community or study help">
                        Ask Uni for Help
                      </button>
                    </div>
                  </div>
                  <div className="rounded-[2rem] bg-surface-container-lowest p-6 shadow-sm">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-2xl bg-primary/10 p-4">
                        <div className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">NGO Links</div>
                        <div className="mt-2 text-2xl font-extrabold text-primary">{COMMUNITY_PARTNERS.length}</div>
                      </div>
                      <div className="rounded-2xl bg-secondary-container/80 p-4">
                        <div className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Family Workshops</div>
                        <div className="mt-2 text-2xl font-extrabold text-secondary">{COMMUNITY_WORKSHOPS.length}</div>
                      </div>
                      <div className="rounded-2xl bg-tertiary-container/80 p-4">
                        <div className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Wellbeing Supports</div>
                        <div className="mt-2 text-2xl font-extrabold text-tertiary">{COMMUNITY_WELLBEING.length}</div>
                      </div>
                      <div className="rounded-2xl bg-surface-container-high p-4">
                        <div className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Values</div>
                        <div className="mt-2 text-lg font-extrabold text-on-surface">Education • Access • Support</div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <section className="mb-8 rounded-[2rem] bg-surface-container-lowest p-6 shadow-sm md:p-8">
                <div className="mb-6">
                  <span className="text-xs font-black uppercase tracking-widest text-primary">What we stand for</span>
                  <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-on-surface">Simple values, real support</h2>
                  <p className="mt-2 text-on-surface-variant">Easy to understand. Easy to trust.</p>
                </div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  {COMMUNITY_VALUES.map((item) => (
                    <div key={item.title} className="rounded-[1.5rem] bg-surface-container-low p-5">
                      <div className="font-bold text-on-surface">{item.title}</div>
                      <p className="mt-2 text-sm text-on-surface-variant">{item.description}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="mb-8 rounded-[2rem] bg-surface-container-lowest p-6 shadow-sm md:p-8">
                <div className="mb-6">
                  <span className="text-xs font-black uppercase tracking-widest text-primary">NGO Connections</span>
                  <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-on-surface">Trusted NGOs</h2>
                  <p className="mt-2 text-on-surface-variant">Quick ways to connect with real support.</p>
                </div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  {COMMUNITY_PARTNERS.map((partner) => (
                    <a
                      key={partner.title}
                      href={partner.url}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-[1.5rem] bg-surface-container-low p-5 transition-all hover:-translate-y-1 hover:shadow-md"
                      data-speak={`${partner.title}. ${partner.description}`}
                    >
                      <span className="rounded-full bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-primary">{partner.tag}</span>
                      <div className="mt-4 font-bold text-on-surface">{partner.title}</div>
                      <p className="mt-2 text-sm text-on-surface-variant">{partner.description}</p>
                      <div className="mt-4 text-xs font-semibold text-primary">Visit organization →</div>
                    </a>
                  ))}
                </div>
              </section>

              <section className="mb-8 rounded-[2rem] bg-surface-container-lowest p-6 shadow-sm md:p-8">
                <div className="mb-6">
                  <span className="text-xs font-black uppercase tracking-widest text-primary">Family Workshops</span>
                  <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-on-surface">Learn together at home</h2>
                  <p className="mt-2 text-on-surface-variant">Small workshops for sign, captions, and communication support.</p>
                </div>
                <div className="grid gap-4 md:grid-cols-3">
                  {COMMUNITY_WORKSHOPS.map((workshop) => (
                    <a
                      key={workshop.title}
                      href={workshop.url}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-[1.5rem] bg-surface-container-low p-5 transition-all hover:-translate-y-1 hover:shadow-md"
                      data-speak={`${workshop.title}. ${workshop.description}`}
                    >
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <span className="rounded-full bg-secondary-container px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-on-secondary-container">Workshop</span>
                        <span className="text-xs font-semibold text-on-surface-variant">{workshop.schedule}</span>
                      </div>
                      <div className="font-bold text-on-surface">{workshop.title}</div>
                      <div className="mt-1 text-xs font-semibold uppercase tracking-widest text-primary">{workshop.partner}</div>
                      <p className="mt-3 text-sm text-on-surface-variant">{workshop.description}</p>
                      <div className="mt-4 text-xs font-semibold text-primary">Open workshop resource →</div>
                    </a>
                  ))}
                </div>
              </section>

              <section className="grid gap-6 md:grid-cols-[1.05fr_0.95fr]">
                <div className="rounded-[2rem] bg-surface-container-lowest p-6 shadow-sm md:p-8">
                  <div className="mb-6">
                    <span className="text-xs font-black uppercase tracking-widest text-primary">Wellbeing</span>
                    <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-on-surface">Gentle mental health support</h2>
                    <p className="mt-2 text-on-surface-variant">A few trusted starting points.</p>
                  </div>
                  <div className="space-y-4">
                    {COMMUNITY_WELLBEING.map((item) => (
                      <a
                        key={item.title}
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="block rounded-[1.5rem] bg-surface-container-low p-5 transition-all hover:-translate-y-1 hover:shadow-md"
                        data-speak={`${item.title}. ${item.description}`}
                      >
                        <div className="font-bold text-on-surface">{item.title}</div>
                        <p className="mt-2 text-sm text-on-surface-variant">{item.description}</p>
                        <div className="mt-4 text-xs font-semibold text-primary">Open support resource →</div>
                      </a>
                    ))}
                  </div>
                </div>

                <div className="rounded-[2rem] bg-surface-container-lowest p-6 shadow-sm md:p-8">
                  <div className="mb-6 flex items-center gap-3">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-white shadow-lg">
                      <MaterialIcon icon="verified_user" className="fill-icon text-3xl" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-extrabold text-on-surface">Why this matters</h2>
                      <p className="text-sm text-on-surface-variant">A simple space for learners and families.</p>
                    </div>
                  </div>
                  <div className="space-y-3 text-sm text-on-surface-variant">
                    <div className="rounded-2xl bg-surface-container-low p-4">Education for all learners.</div>
                    <div className="rounded-2xl bg-surface-container-low p-4">Accessibility support that is easy to use.</div>
                    <div className="rounded-2xl bg-surface-container-low p-4">Helpful NGO and workshop connections.</div>
                    <div className="rounded-2xl bg-surface-container-low p-4">Small steps for family and wellbeing support.</div>
                  </div>
                  <div className="mt-5 rounded-[1.5rem] bg-primary/10 p-5">
                    <div className="mb-2 font-bold text-primary">Start here</div>
                    <p className="text-sm text-on-surface-variant">Pick one NGO, one workshop, and one support resource.</p>
                  </div>
                </div>
              </section>
            </div>
          </div>
        ) : null}

        {currentPage === 'settings' ? (
          <div className="pb-32">
            <div className="mx-auto max-w-3xl px-4 py-8">
              <h1 className="mb-8 text-3xl font-extrabold text-on-surface">Settings</h1>
              <div className="space-y-4">
                <div className="rounded-[1.75rem] bg-surface-container-lowest p-6 shadow-sm">
                  <h2 className="mb-5 flex items-center gap-2 font-bold text-on-surface"><MaterialIcon icon="person" className="text-primary" /> Profile</h2>
                  <div className="mb-5 flex items-center gap-4">
                    <div className="h-16 w-16 overflow-hidden rounded-full bg-primary-container"><img src={user.avatar || PROFILE_IMAGE} alt="Profile" className="h-full w-full object-cover" /></div>
                    <div>
                      <div className="font-bold text-on-surface">{user.name}</div>
                      <div className="text-sm text-on-surface-variant">{user.email}</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">Full Name</label>
                      <input value={profileName} onChange={(event) => setProfileName(event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3 text-sm font-medium outline-none focus:ring-2 focus:ring-primary/30" />
                    </div>
                    <div>
                      <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-on-surface-variant">Email</label>
                      <input value={profileEmail} onChange={(event) => setProfileEmail(event.target.value)} className="w-full rounded-xl bg-surface-container-low px-4 py-3 text-sm font-medium outline-none focus:ring-2 focus:ring-primary/30" />
                    </div>
                  </div>
                  <button onClick={() => void saveProfile()} className="mt-4 w-full rounded-xl bg-gradient-to-br from-primary to-primary-container py-4 font-bold text-white shadow-lg transition-transform hover:scale-105">
                    Save Settings
                  </button>
                </div>

                <div className="rounded-[1.75rem] bg-surface-container-lowest p-6 shadow-sm">
                  <h2 className="mb-5 flex items-center gap-2 font-bold text-on-surface"><MaterialIcon icon="accessibility_new" className="text-primary" /> Accessibility</h2>
                  <div className="space-y-4">
                    {(Object.keys(MODE_META) as AccessibilityMode[]).map((mode) => (
                      <div key={mode} className="flex items-center justify-between rounded-xl bg-surface-container-low p-4">
                        <div className="flex items-center gap-3">
                          <MaterialIcon icon={MODE_META[mode].icon} className="text-on-surface-variant" />
                          <span className="text-sm font-semibold">{MODE_META[mode].label}</span>
                        </div>
                        <ToggleSwitch checked={user.accessibilityMode === mode} onChange={() => { void setMode(user.accessibilityMode === mode ? null : mode); }} />
                      </div>
                    ))}
                    <div className="flex items-center justify-between rounded-xl bg-surface-container-low p-4">
                      <div className="flex items-center gap-3"><MaterialIcon icon="contrast" className="text-on-surface-variant" /><span className="text-sm font-semibold">High Contrast</span></div>
                      <ToggleSwitch checked={user.highContrast} onChange={() => { void toggleHighContrast(); }} />
                    </div>
                    <div className="rounded-xl bg-surface-container-low p-4">
                      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                        <div className="flex items-center gap-3"><MaterialIcon icon="format_size" className="text-on-surface-variant" /><span className="text-sm font-semibold">Text Size</span></div>
                        <div className="flex items-center gap-3 self-end md:self-auto">
                          <button
                            onClick={() => void adjustFontScale(-1)}
                            disabled={fontScalePercent <= 100}
                            className="flex h-10 w-10 items-center justify-center rounded-full border border-outline-variant bg-white text-on-surface transition-transform hover:scale-105 disabled:cursor-not-allowed disabled:opacity-40"
                            aria-label="Decrease text size"
                          >
                            <MaterialIcon icon="remove" className="text-base" />
                          </button>
                          <div className="min-w-[4.5rem] text-center text-sm font-bold text-primary">{fontScalePercent}%</div>
                          <button
                            onClick={() => void adjustFontScale(1)}
                            disabled={fontScalePercent >= 160}
                            className="flex h-10 w-10 items-center justify-center rounded-full border border-outline-variant bg-white text-on-surface transition-transform hover:scale-105 disabled:cursor-not-allowed disabled:opacity-40"
                            aria-label="Increase text size"
                          >
                            <MaterialIcon icon="add" className="text-base" />
                          </button>
                        </div>
                      </div>
                      <div className="mt-3 text-xs font-medium text-on-surface-variant">Current reading size: {fontScalePercent}%. Use 100% to return to the default size.</div>
                    </div>
                  </div>
                </div>

                <div className="rounded-[1.75rem] bg-surface-container-lowest p-6 shadow-sm">
                  <h2 className="mb-5 flex items-center gap-2 font-bold text-on-surface"><MaterialIcon icon="monitoring" className="text-primary" /> Overall Progress</h2>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                    <StatCard title="Course Progress" value={`${overallProgress}%`} accent="text-primary" />
                    <StatCard title="Average Quiz Score" value={`${averageScore}%`} accent="text-tertiary" />
                    <StatCard title="Study Hours" value={`${user.totalStudyHours}h`} accent="text-secondary" />
                    <StatCard title="Lessons Complete" value={`${insights?.completedLessons ?? 0}`} accent="text-on-surface" />
                  </div>
                  <div className="mt-5 space-y-3">
                    {activeCourses.map((course) => (
                      <div key={course.id}>
                        <div className="mb-1 flex justify-between text-sm"><span className="font-semibold text-on-surface">{course.title}</span><span className="text-on-surface-variant">{course.progress}%</span></div>
                        <div className="h-2 rounded-full bg-surface-container-highest"><div className="h-2 rounded-full bg-primary" style={{ width: `${course.progress}%` }} /></div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-[1.75rem] bg-surface-container-lowest p-6 shadow-sm">
                  <h2 className="mb-5 flex items-center gap-2 font-bold text-on-surface"><MaterialIcon icon="feedback" className="text-primary" /> Feedback</h2>
                  <div className="space-y-4">
                    <select value={feedbackType} onChange={(event) => setFeedbackType(event.target.value as Feedback['type'])} className="w-full rounded-xl bg-surface-container-low px-4 py-3 text-sm font-medium outline-none focus:ring-2 focus:ring-primary/30">
                      <option value="improvement">Improvement</option>
                      <option value="bug">Bug Report</option>
                      <option value="feature">Feature Request</option>
                      <option value="other">Other</option>
                    </select>
                    <textarea value={feedbackMessage} onChange={(event) => setFeedbackMessage(event.target.value)} rows={4} placeholder="Tell us what can be improved for accessibility or learning..." className="w-full resize-none rounded-xl bg-surface-container-low px-4 py-3 text-sm font-medium outline-none focus:ring-2 focus:ring-primary/30" />
                    <button onClick={() => void submitFeedback()} className="w-full rounded-xl bg-primary py-3 font-bold text-white transition-transform hover:scale-105">Submit Feedback</button>
                  </div>
                </div>

                <div className="rounded-[1.75rem] bg-surface-container-lowest p-6 shadow-sm">
                  <h2 className="mb-5 flex items-center gap-2 font-bold text-on-surface"><MaterialIcon icon="info" className="text-primary" /> About UniLearn</h2>
                  <div className="space-y-3 text-sm text-on-surface-variant">
                    <p>UniLearn is an inclusive learning platform designed to support disabled learners with clearer navigation, stronger accessibility tools, better analytics, and a more helpful AI assistant.</p>
                    <p>This version uses disability-specific workspaces so learners do not need to jump between confusing pages just to study, check progress, and ask for help.</p>
                    <div className="grid grid-cols-2 gap-4 pt-2">
                      <div><div className="font-bold text-on-surface">Version</div><p>3.0.0</p></div>
                      <div><div className="font-bold text-on-surface">Updated</div><p>{new Date().toLocaleDateString()}</p></div>
                    </div>
                  </div>
                </div>

                {feedbackNotice ? <div className="rounded-xl bg-primary/10 p-4 text-sm font-semibold text-primary">{feedbackNotice}</div> : null}
              </div>
            </div>
          </div>
        ) : null}
      </main>

      <nav className="fixed bottom-0 left-0 z-50 flex w-full items-center justify-around bg-white/80 px-6 pb-8 pt-4 shadow-[0_-12px_24px_rgba(55,56,48,0.1)] backdrop-blur-2xl md:hidden">
        {([
          ['home', 'home', 'Home'],
          ['support', 'school', 'Workspace'],
          ['community', 'groups', 'Community'],
          ['settings', 'person', 'Settings'],
        ] as const).map(([page, icon, label]) => (
          <button key={page} onClick={() => navigate(page)} className={`flex flex-col items-center justify-center ${currentPage === page ? 'text-primary' : 'text-on-surface-variant opacity-70'}`} data-speak={label}>
            <MaterialIcon icon={icon} />
            <span className="text-[11px] font-bold uppercase tracking-widest">{label}</span>
          </button>
        ))}
      </nav>

      <div className="fixed bottom-24 right-6 z-[70] md:bottom-8">
        <button onClick={() => navigate('support', 'assistant')} className="group flex h-16 w-16 items-center justify-center rounded-full bg-surface-container-lowest/80 text-primary shadow-2xl backdrop-blur-xl transition-transform hover:scale-110" data-speak="Open AI assistant section">
          <MaterialIcon icon="smart_toy" className="fill-icon text-4xl transition-transform group-hover:rotate-12" />
        </button>
      </div>

      {isLoading ? (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-surface/80 backdrop-blur-sm">
          <div className="flex items-center gap-4 rounded-2xl bg-surface-container-lowest p-8 shadow-2xl">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            <span className="font-bold text-on-surface">{loadingMessage || 'Loading...'}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default App;
