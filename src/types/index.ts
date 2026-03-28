export type AccessibilityMode = 'blind' | 'dyslexia' | 'hearing' | 'speech';

export interface Badge {
  id: string;
  name: string;
  description: string;
  icon: string;
  earnedAt: string;
}

export interface QuizScore {
  quizId: string;
  score: number;
  totalQuestions: number;
  completedAt: string;
  subject: string;
}

export interface LearningResource {
  id: string;
  title: string;
  type: 'article' | 'video' | 'practice' | 'worksheet' | 'podcast';
  description: string;
  url: string;
  duration?: string;
  accessibleNote?: string;
}

export interface Question {
  id: string;
  question: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
}

export interface Quiz {
  id: string;
  questions: Question[];
  passingScore: number;
  timeLimit?: number;
}

export interface Module {
  id: string;
  title: string;
  description: string;
  content: string;
  completed: boolean;
  order: number;
  keyPoints: string[];
  quizId?: string;
  resources: LearningResource[];
}

export interface Course {
  id: string;
  title: string;
  subject: string;
  description: string;
  modules: Module[];
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  estimatedHours: number;
  enrolled: boolean;
  progress: number;
  completed?: boolean;
  color: 'primary' | 'secondary' | 'tertiary' | 'neutral';
  icon: string;
  resources: LearningResource[];
}

export interface DailyChallenge {
  id: string;
  question: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
  completed: boolean;
  reward: number;
  date?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface Feedback {
  id: string;
  userId: string;
  type: 'bug' | 'feature' | 'improvement' | 'other';
  message: string;
  rating?: number;
  createdAt: string;
  resolved: boolean;
}

export interface ProgressData {
  date: string;
  score: number;
  hoursStudied: number;
  activity: string;
  subject: string;
}

export interface LearnerInsights {
  weeklyStudyHours: number;
  previousWeeklyStudyHours: number;
  weeklyAverageScore: number;
  previousWeeklyAverageScore: number;
  strongestSubject: string;
  focusSubject: string;
  studyConsistency: number;
  completedLessons: number;
  activeCourses: number;
  recommendations: string[];
  currentFocusCourseId?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
  points: number;
  streak: number;
  totalStudyHours: number;
  badges: Badge[];
  accessibilityMode: AccessibilityMode | null;
  highContrast: boolean;
  largeText: boolean;
  fontScale: number;
  completedCourses: string[];
  quizScores: QuizScore[];
  createdAt: string;
}
