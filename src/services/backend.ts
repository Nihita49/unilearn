import type {
  AccessibilityMode,
  ChatMessage,
  Course,
  DailyChallenge,
  Feedback,
  LearnerInsights,
  LearningResource,
  ProgressData,
  Question,
  Quiz,
  User,
} from '../types';

class BackendService {
  private readonly keys = {
    user: 'unilearn_user',
    courses: 'unilearn_courses',
    dailyChallenge: 'unilearn_daily_challenge',
    feedback: 'unilearn_feedback',
    progress: 'unilearn_progress',
  };

  private async simulateDelay(min = 180, max = 520): Promise<void> {
    const delay = Math.random() * (max - min) + min;
    await new Promise((resolve) => setTimeout(resolve, delay));
  }

  private read<T>(key: string): T | null {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  }

  private write<T>(key: string, value: T): void {
    localStorage.setItem(key, JSON.stringify(value));
  }

  private resource(
    id: string,
    title: string,
    type: LearningResource['type'],
    description: string,
    url: string,
    duration?: string,
    accessibleNote?: string,
  ): LearningResource {
    return { id, title, type, description, url, duration, accessibleNote };
  }

  async getUser(_userId: string): Promise<User> {
    await this.simulateDelay();
    const stored = this.read<Partial<User>>(this.keys.user);
    if (stored) {
      const normalized: User = {
        ...this.createMockUser(),
        ...stored,
        fontScale: typeof stored.fontScale === 'number' ? stored.fontScale : (stored.largeText ? 1.2 : 1),
      };
      this.write(this.keys.user, normalized);
      return normalized;
    }
    const seeded = this.createMockUser();
    this.write(this.keys.user, seeded);
    return seeded;
  }

  async updateUser(updates: Partial<User>): Promise<User> {
    await this.simulateDelay();
    const current = await this.getUser('1');
    const updated: User = { ...current, ...updates };
    this.write(this.keys.user, updated);
    return updated;
  }

  async getCourses(): Promise<Course[]> {
    await this.simulateDelay();
    const stored = this.read<Course[]>(this.keys.courses);
    if (stored) {
      return stored;
    }
    const seeded = this.createMockCourses();
    this.write(this.keys.courses, seeded);
    return seeded;
  }

  async enrollCourse(courseId: string): Promise<Course[]> {
    await this.simulateDelay();
    const courses = await this.getCourses();
    const updated = courses.map((course) =>
      course.id === courseId ? { ...course, enrolled: true } : course,
    );
    this.write(this.keys.courses, updated);
    await this.addProgressEntry({
      date: new Date().toISOString(),
      score: 72,
      hoursStudied: 0.4,
      activity: `Enrolled in ${updated.find((course) => course.id === courseId)?.title ?? 'a course'}`,
      subject: updated.find((course) => course.id === courseId)?.subject ?? 'General',
    });
    return updated;
  }

  async updateCourseProgress(courseId: string, progress: number): Promise<Course> {
    await this.simulateDelay();
    const courses = await this.getCourses();
    const nextCourses = courses.map((course) => {
      if (course.id !== courseId) {
        return course;
      }
      const completed = progress >= 100;
      return {
        ...course,
        progress,
        completed,
        modules: course.modules.map((module, index) => ({
          ...module,
          completed: completed ? true : index < Math.max(1, Math.round((progress / 100) * course.modules.length)),
        })),
      };
    });

    const target = nextCourses.find((course) => course.id === courseId);
    if (!target) {
      throw new Error('Course not found');
    }

    this.write(this.keys.courses, nextCourses);

    const user = await this.getUser('1');
    const completedCourses = target.completed
      ? Array.from(new Set([...user.completedCourses, target.id]))
      : user.completedCourses;

    const hasBadge = user.badges.some((badge) => badge.name === `${target.title} Completion`);
    const updatedUser: User = {
      ...user,
      points: user.points + (progress >= 100 ? 120 : 30),
      totalStudyHours: Number((user.totalStudyHours + 0.7).toFixed(1)),
      completedCourses,
      badges: progress >= 100 && !hasBadge
        ? [
            ...user.badges,
            {
              id: `badge-${Date.now()}`,
              name: `${target.title} Completion`,
              description: `Completed ${target.title}`,
              icon: target.icon,
              earnedAt: new Date().toISOString(),
            },
          ]
        : user.badges,
    };

    this.write(this.keys.user, updatedUser);
    await this.addProgressEntry({
      date: new Date().toISOString(),
      score: Math.max(60, target.progress),
      hoursStudied: 0.7,
      activity: `Studied ${target.title}`,
      subject: target.subject,
    });

    return target;
  }

  async getQuiz(quizId: string): Promise<Quiz> {
    await this.simulateDelay();
    const quiz = this.createQuizzes()[quizId];
    if (!quiz) {
      throw new Error('Quiz not found');
    }
    return quiz;
  }

  async submitQuiz(
    quizId: string,
    answers: Map<string, number>,
  ): Promise<{ score: number; total: number; passed: boolean }> {
    await this.simulateDelay(250, 600);
    const quiz = await this.getQuiz(quizId);
    let correct = 0;

    quiz.questions.forEach((question) => {
      if (answers.get(question.id) === question.correctAnswer) {
        correct += 1;
      }
    });

    const score = Math.round((correct / quiz.questions.length) * 100);
    const passed = score >= quiz.passingScore;
    const course = (await this.getCourses()).find((item) => item.modules.some((module) => module.quizId === quizId));
    const subject = course?.subject ?? 'General';

    const user = await this.getUser('1');
    const updatedUser: User = {
      ...user,
      quizScores: [
        ...user.quizScores,
        {
          quizId,
          score,
          totalQuestions: quiz.questions.length,
          completedAt: new Date().toISOString(),
          subject,
        },
      ],
      points: user.points + (passed ? 80 : 20),
      streak: passed ? user.streak + 1 : user.streak,
      totalStudyHours: Number((user.totalStudyHours + 0.5).toFixed(1)),
    };

    this.write(this.keys.user, updatedUser);

    if (course && passed) {
      const nextProgress = Math.min(100, Math.max(course.progress, course.progress + 15));
      await this.updateCourseProgress(course.id, nextProgress);
    } else {
      await this.addProgressEntry({
        date: new Date().toISOString(),
        score,
        hoursStudied: 0.5,
        activity: `Completed a quiz in ${subject}`,
        subject,
      });
    }

    return { score, total: quiz.questions.length, passed };
  }

  async getDailyChallenge(): Promise<DailyChallenge> {
    await this.simulateDelay();
    const today = new Date().toDateString();
    const stored = this.read<DailyChallenge>(this.keys.dailyChallenge);
    if (stored?.date === today) {
      return stored;
    }
    const challenge = this.createMockDailyChallenge(today);
    this.write(this.keys.dailyChallenge, challenge);
    return challenge;
  }

  async completeDailyChallenge(answerIndex: number): Promise<{ correct: boolean; reward: number }> {
    await this.simulateDelay();
    const challenge = await this.getDailyChallenge();
    const correct = answerIndex === challenge.correctAnswer;
    if (!challenge.completed && correct) {
      const updatedChallenge = { ...challenge, completed: true };
      this.write(this.keys.dailyChallenge, updatedChallenge);
      const user = await this.getUser('1');
      this.write(this.keys.user, {
        ...user,
        points: user.points + challenge.reward,
        streak: user.streak + 1,
      });
      await this.addProgressEntry({
        date: new Date().toISOString(),
        score: 88,
        hoursStudied: 0.2,
        activity: 'Completed the daily challenge',
        subject: 'Biology',
      });
      return { correct: true, reward: challenge.reward };
    }
    return { correct, reward: 0 };
  }

  async submitFeedback(
    feedback: Omit<Feedback, 'id' | 'createdAt' | 'resolved'>,
  ): Promise<Feedback> {
    await this.simulateDelay();
    const saved = this.read<Feedback[]>(this.keys.feedback) ?? [];
    const record: Feedback = {
      ...feedback,
      id: `feedback-${Date.now()}`,
      createdAt: new Date().toISOString(),
      resolved: false,
    };
    this.write(this.keys.feedback, [record, ...saved]);
    return record;
  }

  async getProgressData(): Promise<ProgressData[]> {
    await this.simulateDelay();
    const stored = this.read<ProgressData[]>(this.keys.progress);
    if (stored && stored.length > 0) {
      return stored;
    }
    const seeded = this.seedProgress();
    this.write(this.keys.progress, seeded);
    return seeded;
  }

  async getLearnerInsights(userId: string): Promise<LearnerInsights> {
    await this.simulateDelay(180, 360);
    await this.getUser(userId);
    const [courses, progress] = await Promise.all([
      this.getCourses(),
      this.getProgressData(),
    ]);

    const now = Date.now();
    const sevenDays = 7 * 86400000;
    const recent = progress.filter((entry) => now - new Date(entry.date).getTime() <= sevenDays);
    const previous = progress.filter((entry) => {
      const age = now - new Date(entry.date).getTime();
      return age > sevenDays && age <= sevenDays * 2;
    });

    const weeklyStudyHours = Number(recent.reduce((sum, entry) => sum + entry.hoursStudied, 0).toFixed(1));
    const previousWeeklyStudyHours = Number(previous.reduce((sum, entry) => sum + entry.hoursStudied, 0).toFixed(1));
    const weeklyAverageScore = recent.length > 0
      ? Math.round(recent.reduce((sum, entry) => sum + entry.score, 0) / recent.length)
      : 0;
    const previousWeeklyAverageScore = previous.length > 0
      ? Math.round(previous.reduce((sum, entry) => sum + entry.score, 0) / previous.length)
      : 0;

    const subjectMap = new Map<string, { total: number; count: number }>();
    progress.forEach((entry) => {
      const current = subjectMap.get(entry.subject) ?? { total: 0, count: 0 };
      subjectMap.set(entry.subject, { total: current.total + entry.score, count: current.count + 1 });
    });

    const rankedSubjects = Array.from(subjectMap.entries())
      .map(([subject, stats]) => ({
        subject,
        average: Math.round(stats.total / stats.count),
      }))
      .sort((a, b) => b.average - a.average);

    const activeCourses = courses.filter((course) => course.enrolled);
    const focusCourse = [...activeCourses]
      .filter((course) => course.progress < 100)
      .sort((a, b) => a.progress - b.progress)[0] ?? activeCourses[0];

    const studiedDays = new Set(
      progress
        .filter((entry) => now - new Date(entry.date).getTime() <= 14 * 86400000)
        .map((entry) => new Date(entry.date).toDateString()),
    ).size;

    const recommendations: string[] = [];
    if (weeklyAverageScore < 78) {
      recommendations.push('Spend 15 minutes on practice questions before the next quiz to improve recall.');
    }
    if (weeklyStudyHours < 4) {
      recommendations.push('Increase study time with two short sessions this week to build consistency.');
    }
    if (focusCourse) {
      recommendations.push(`Continue ${focusCourse.title}; it is your best next course for progress gains.`);
    }
    if (rankedSubjects.length > 1) {
      recommendations.push(`Your strongest subject is ${rankedSubjects[0].subject}, while ${rankedSubjects[rankedSubjects.length - 1].subject} needs more review.`);
    }
    if (recommendations.length === 0) {
      recommendations.push('You are progressing steadily. Keep alternating review, practice, and quizzes.');
    }

    return {
      weeklyStudyHours,
      previousWeeklyStudyHours,
      weeklyAverageScore,
      previousWeeklyAverageScore,
      strongestSubject: rankedSubjects[0]?.subject ?? 'General',
      focusSubject: rankedSubjects[rankedSubjects.length - 1]?.subject ?? 'General',
      studyConsistency: Math.round((studiedDays / 14) * 100),
      completedLessons: courses.reduce((sum, course) => sum + course.modules.filter((module) => module.completed).length, 0),
      activeCourses: activeCourses.length,
      recommendations,
      currentFocusCourseId: focusCourse?.id,
    };
  }

  async searchResources(query: string, courseId?: string): Promise<LearningResource[]> {
    await this.simulateDelay(120, 260);
    const courses = await this.getCourses();
    const scopedCourses = courseId ? courses.filter((course) => course.id === courseId) : courses;
    const allResources = scopedCourses.flatMap((course) => [
      ...course.resources,
      ...course.modules.flatMap((module) => module.resources),
    ]);
    const uniqueResources = allResources.filter(
      (resource, index, array) => array.findIndex((item) => item.id === resource.id) === index,
    );

    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return uniqueResources.slice(0, 12);
    }

    return uniqueResources
      .map((resource) => ({
        resource,
        score: this.scoreRelevance(
          normalized,
          `${resource.title} ${resource.description} ${resource.type} ${resource.accessibleNote ?? ''}`.toLowerCase(),
        ),
      }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((item) => item.resource)
      .slice(0, 12);
  }

  private async addProgressEntry(entry: ProgressData): Promise<void> {
    const existing = await this.getProgressData();
    const next = [...existing, entry].slice(-60);
    this.write(this.keys.progress, next);
  }

  async sendChatMessage(
    message: string,
    history: ChatMessage[],
    accessibilityMode: AccessibilityMode | null,
    context?: { currentCourseId?: string; userId?: string },
  ): Promise<string> {
    await this.simulateDelay(120, 240);

    const prompt = message.trim();
    const normalized = prompt.toLowerCase();
    const [courses, user, insights] = await Promise.all([
      this.getCourses(),
      this.getUser(context?.userId ?? '1'),
      this.getLearnerInsights(context?.userId ?? '1'),
    ]);

    const selectedCourse = courses.find((course) => course.id === context?.currentCourseId)
      ?? courses.find((course) => course.id === insights.currentFocusCourseId)
      ?? courses.find((course) => course.enrolled)
      ?? courses[0];
    const currentModule = selectedCourse?.modules.find((module) => !module.completed) ?? selectedCourse?.modules[0];

    const recentContext = history.slice(-8).map((item) => item.content).join(' ');
    const lastAssistantMessage = [...history].reverse().find((item) => item.role === 'assistant')?.content ?? '';
    const lastUserMessage = [...history].reverse().find((item) => item.role === 'user')?.content ?? '';
    const semanticQuery = /(explain more|tell me more|again|that|this|it|more detail|go deeper|give example|show me|why|how)/.test(normalized)
      ? `${prompt} ${lastUserMessage} ${lastAssistantMessage} ${recentContext}`
      : `${prompt} ${selectedCourse?.title ?? ''} ${selectedCourse?.subject ?? ''} ${currentModule?.title ?? ''}`;

    const knowledge = this.buildKnowledge(courses);
    const relevant = knowledge
      .map((item) => ({
        ...item,
        score: this.scoreRelevance(semanticQuery.toLowerCase(), item.searchText)
          + (selectedCourse && item.courseId === selectedCourse.id ? 4 : 0)
          + (currentModule && item.moduleTitle === currentModule.title ? 3 : 0),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .filter((item) => item.score > 0);

    const intent = this.detectIntent(normalized);

    let answer: string;
    switch (intent) {
      case 'greeting':
        answer = this.buildAssistantIdentityResponse(selectedCourse, currentModule, insights);
        break;
      case 'progress':
        answer = this.buildProgressResponse(insights, selectedCourse, currentModule);
        break;
      case 'plan':
        answer = this.buildStudyPlanResponse(selectedCourse, currentModule, relevant, insights);
        break;
      case 'recommend':
        answer = this.buildRecommendationResponse(courses, selectedCourse, currentModule, insights);
        break;
      case 'resource':
        answer = this.buildResourceResponse(relevant, courses, selectedCourse);
        break;
      case 'quiz':
        answer = this.buildQuizResponse(relevant, courses, selectedCourse);
        break;
      case 'hint':
        answer = this.buildHintResponse(prompt, relevant, selectedCourse);
        break;
      case 'compare':
        answer = this.buildComparisonResponse(relevant, courses, selectedCourse);
        break;
      case 'example':
        answer = this.buildExampleResponse(relevant, selectedCourse, currentModule);
        break;
      case 'summary':
        answer = this.buildSummaryResponse(relevant, selectedCourse, currentModule, lastAssistantMessage || prompt);
        break;
      case 'exam':
        answer = this.buildExamPrepResponse(relevant, selectedCourse, currentModule, insights);
        break;
      case 'weakness':
        answer = this.buildWeakAreaResponse(relevant, selectedCourse, insights);
        break;
      case 'simplify':
        answer = this.buildSimplifiedResponse(relevant, lastAssistantMessage || prompt, selectedCourse);
        break;
      default:
        answer = this.buildTeachingResponse(prompt, relevant, courses, selectedCourse, currentModule, user, insights);
        break;
    }

    return this.formatForAccessibility(answer, accessibilityMode);
  }

  clearAllData(): void {
    Object.values(this.keys).forEach((key) => localStorage.removeItem(key));
  }

  private detectIntent(message: string): 'greeting' | 'teach' | 'progress' | 'plan' | 'recommend' | 'resource' | 'quiz' | 'hint' | 'compare' | 'simplify' | 'example' | 'summary' | 'exam' | 'weakness' {
    if (/(^hi$|^hello$|^hey$|who are you|what can you do|help me study)/.test(message)) return 'greeting';
    if (/(progress|analytics|trend|score|how am i doing|performance)/.test(message)) return 'progress';
    if (/(plan|schedule|study plan|roadmap|what should i do next|next step|checklist)/.test(message)) return 'plan';
    if (/(recommend|suggest|which course|next course|what should i learn)/.test(message)) return 'recommend';
    if (/(resource|materials|article|video|worksheet|practice|reading)/.test(message)) return 'resource';
    if (/(quiz me|give me a quiz|question me|test me|mcq|practice question)/.test(message)) return 'quiz';
    if (/(hint|clue)/.test(message)) return 'hint';
    if (/(compare|difference|versus|vs\b)/.test(message)) return 'compare';
    if (/(example|real world|show me how|use in real life|worked example)/.test(message)) return 'example';
    if (/(summary|summarize|recap|revision notes)/.test(message)) return 'summary';
    if (/(exam|test prep|revision plan|final|assessment prep)/.test(message)) return 'exam';
    if (/(weak|struggle|stuck|hard for me|confusing|difficult area)/.test(message)) return 'weakness';
    if (/(simple|simplify|easier|again|shorter)/.test(message)) return 'simplify';
    return 'teach';
  }

  private buildAssistantIdentityResponse(
    selectedCourse?: Course,
    currentModule?: Course['modules'][number],
    insights?: LearnerInsights,
  ): string {
    return this.assembleResponse({
      headline: 'Uni — your course-aware study copilot',
      summary: 'I give focused help using your active course, current lesson, progress trends, and learning resources, so the support feels specific instead of generic.',
      keyPoints: [
        `Current course context: ${selectedCourse?.title ?? 'your active course'}`,
        `Current lesson focus: ${currentModule?.title ?? 'your next module'}`,
        `Progress coaching: ${insights ? `${insights.weeklyAverageScore}% weekly average and ${insights.weeklyStudyHours} study hours` : 'available whenever you ask'}`,
      ],
      steps: [
        'Ask for an explanation, worked example, quiz, study plan, or resource path.',
        'Ask me to analyze your weak area or recommend the best next action.',
        'Use voice or text and I will adapt the answer to your support mode.',
      ],
      followUps: this.buildFollowUpSuggestions(selectedCourse?.title, selectedCourse, 'default'),
    });
  }

  private buildHintResponse(_prompt: string, relevant: KnowledgeItem[], selectedCourse?: Course): string {
    const topic = relevant[0];
    if (!topic) {
      return this.assembleResponse({
        headline: 'Hint',
        summary: 'Focus on the main job in the process before looking at details.',
        keyPoints: [
          'Remove answer choices that describe a completely different role.',
          'Look for the option that matches the core function, not just a familiar word.',
        ],
        steps: ['Re-read the question stem.', 'Identify the main action.', 'Eliminate two clearly wrong choices first.'],
        followUps: ['Give me another hint', 'Explain the concept behind this question'],
      });
    }

    return this.assembleResponse({
      headline: `Hint for ${topic.moduleTitle}`,
      summary: `Start from this idea: ${(topic.keyPoints[0] ?? 'identify the main purpose first').toLowerCase()}.`,
      keyPoints: [
        `Think about the main function of ${topic.title.toLowerCase()}.`,
        'Check which option best matches that function.',
        'Ignore options that describe a side detail instead of the main role.',
      ],
      analytics: selectedCourse ? `This hint is aligned to your current course, ${selectedCourse.title}.` : undefined,
      followUps: ['Give me a second hint', 'Explain why the right answer fits'],
    });
  }

  private buildQuizResponse(relevant: KnowledgeItem[], courses: Course[], selectedCourse?: Course): string {
    const topic = relevant[0] ?? this.buildKnowledge(courses)[0];
    if (!topic || topic.questions.length === 0) {
      return this.assembleResponse({
        headline: 'Mini practice challenge',
        summary: 'What do producers do in an ecosystem?',
        keyPoints: ['A) Hunt prey', 'B) Make their own food', 'C) Break rocks', 'D) Store sound'],
        example: 'Best answer: B. Producers make their own food, usually using sunlight.',
        followUps: ['Give me another quiz', 'Explain why producers matter'],
      });
    }

    const question = topic.questions[0];
    return this.assembleResponse({
      headline: `Mini challenge from ${selectedCourse?.title ?? topic.courseTitle}`,
      summary: question.question,
      keyPoints: question.options.map((option, index) => `${String.fromCharCode(65 + index)}) ${option}`),
      example: `Check your thinking with this answer: ${question.options[question.correctAnswer]}. ${question.explanation}`,
      followUps: ['Give me a harder question', 'Quiz me on another topic', 'Explain this answer step by step'],
    });
  }

  private buildResourceResponse(relevant: KnowledgeItem[], courses: Course[], selectedCourse?: Course): string {
    const resourcePool = relevant.flatMap((item) => item.resources);
    const fallback = selectedCourse ? [...selectedCourse.resources, ...selectedCourse.modules.flatMap((module) => module.resources)] : courses.flatMap((course) => course.resources);
    const list = (resourcePool.length > 0 ? resourcePool : fallback)
      .filter((resource, index, array) => array.findIndex((item) => item.id === resource.id) === index)
      .slice(0, 4);

    return this.assembleResponse({
      headline: 'Best next resources',
      summary: 'I ranked these to move from explanation to practice in a useful order.',
      keyPoints: list.map((resource, index) => `${index + 1}. ${resource.title} — ${resource.description}${resource.accessibleNote ? ` (${resource.accessibleNote})` : ''}`),
      steps: [
        'Start with the first explanation resource.',
        'Move to one practice or worksheet resource next.',
        'Come back and ask me to quiz you on the same topic.',
      ],
      followUps: this.buildFollowUpSuggestions(selectedCourse?.title, selectedCourse, 'resource'),
    });
  }

  private buildSimplifiedResponse(relevant: KnowledgeItem[], fallbackText: string, selectedCourse?: Course): string {
    const item = relevant[0];
    if (!item) {
      return this.assembleResponse({
        headline: 'Simple explanation',
        summary: fallbackText.replace(/\s+/g, ' ').trim(),
        steps: ['Focus on one idea first.', 'Attach one example to it.', 'Then test yourself with one short question.'],
        analytics: selectedCourse ? `This is simplified for your current course, ${selectedCourse.title}.` : undefined,
      });
    }

    return this.assembleResponse({
      headline: `Simple explanation for ${item.moduleTitle}`,
      summary: item.simpleSummary,
      keyPoints: [item.keyPoints[0] ?? 'Focus on the main function first', 'Ignore extra details until the main idea feels clear'],
      example: `Think of it this way: ${item.title.toLowerCase()} works because one main job leads to one clear result.`,
      followUps: ['Make this even simpler', 'Give me one example', 'Quiz me on this'],
    });
  }

  private buildComparisonResponse(relevant: KnowledgeItem[], courses: Course[], selectedCourse?: Course): string {
    const pool = relevant.length >= 2 ? relevant.slice(0, 2) : this.buildKnowledge(courses).slice(0, 2);
    if (pool.length < 2) {
      return this.assembleResponse({
        headline: 'Comparison help',
        summary: 'Tell me the two ideas you want compared and I will break down purpose, process, examples, and common mistakes.',
        followUps: ['Compare producers and consumers', 'Difference between food chain and food web'],
      });
    }

    return this.assembleResponse({
      headline: `Compare: ${pool[0].moduleTitle} and ${pool[1].moduleTitle}`,
      summary: 'Here is the key contrast in a study-friendly format.',
      keyPoints: [
        `${pool[0].moduleTitle}: ${pool[0].simpleSummary}`,
        `${pool[1].moduleTitle}: ${pool[1].simpleSummary}`,
        'Main difference: the first concept handles one part of the system, while the second explains another role or process.',
      ],
      analytics: selectedCourse ? `Both comparisons are connected back to ${selectedCourse.title}.` : undefined,
      followUps: ['Give me a table-style comparison', 'Now quiz me on the difference'],
    });
  }

  private buildExampleResponse(
    relevant: KnowledgeItem[],
    selectedCourse?: Course,
    currentModule?: Course['modules'][number],
  ): string {
    const topic = relevant[0];
    if (!topic) {
      return this.assembleResponse({
        headline: 'Worked example',
        summary: 'Take the concept, connect it to one real situation, and explain the result in one sentence.',
        steps: ['Identify the core idea.', 'Attach one realistic example.', 'State the outcome clearly.'],
        followUps: ['Give me another example', 'Turn that into a quiz question'],
      });
    }

    const firstPoint = topic.keyPoints[0] ?? 'start from the main job of the concept';
    return this.assembleResponse({
      headline: `Worked example for ${topic.moduleTitle}`,
      summary: `Imagine a learner in ${selectedCourse?.title ?? topic.courseTitle} working on ${currentModule?.title ?? topic.moduleTitle}.`,
      keyPoints: [
        `First identify the main idea: ${firstPoint.toLowerCase()}.`,
        'Next connect that idea to a real case or observation.',
        'Then explain the result in one sentence that a teacher could mark clearly.',
      ],
      example: `This turns ${topic.title.toLowerCase()} from a definition into a usable exam-style answer.`,
      followUps: ['Give me a real-world example', 'Now simplify that example'],
    });
  }

  private buildSummaryResponse(
    relevant: KnowledgeItem[],
    selectedCourse?: Course,
    currentModule?: Course['modules'][number],
    fallbackText?: string,
  ): string {
    const topic = relevant[0];
    if (!topic) {
      return this.assembleResponse({
        headline: 'Quick recap',
        summary: fallbackText ?? 'Here is your recap.',
        steps: ['Keep the definition.', 'Keep one example.', 'Keep one reason it matters.'],
      });
    }

    return this.assembleResponse({
      headline: `Quick recap for ${currentModule?.title ?? topic.moduleTitle}`,
      summary: topic.simpleSummary,
      keyPoints: topic.keyPoints.slice(0, 3),
      analytics: selectedCourse ? `This recap supports your progress in ${selectedCourse.title}.` : undefined,
      followUps: ['Make it shorter', 'Turn this into revision notes', 'Quiz me on this recap'],
    });
  }

  private buildExamPrepResponse(
    relevant: KnowledgeItem[],
    selectedCourse?: Course,
    currentModule?: Course['modules'][number],
    insights?: LearnerInsights,
  ): string {
    const topic = relevant[0];
    return this.assembleResponse({
      headline: 'Exam-prep coaching',
      summary: `Use a focused revision cycle for ${currentModule?.title ?? topic?.moduleTitle ?? selectedCourse?.title ?? 'this topic'}.`,
      keyPoints: [
        'Start with a 5-minute recap of the main definition and function.',
        'Practice one worked example and one quiz question.',
        `Watch your weaker area: ${insights?.focusSubject ?? 'the topic you find least confident'}.`,
      ],
      steps: [
        'Review one explanation resource for 8 minutes.',
        'Do one practice question without notes.',
        'Check mistakes and ask me for a correction explanation.',
        'Finish with a two-sentence summary from memory.',
      ],
      followUps: ['Build me a 20-minute revision plan', 'Quiz me like an exam coach'],
    });
  }

  private buildWeakAreaResponse(relevant: KnowledgeItem[], selectedCourse: Course | undefined, insights: LearnerInsights): string {
    const topic = relevant[0];
    return this.assembleResponse({
      headline: 'Weak-area analysis',
      summary: `Your current review priority is ${insights.focusSubject}.`,
      keyPoints: [
        `Strongest subject: ${insights.strongestSubject}`,
        `Needs more review: ${insights.focusSubject}`,
        selectedCourse ? `Best course to improve now: ${selectedCourse.title}` : 'Use your current active course for improvement',
      ],
      analytics: topic ? `A good place to start is ${topic.moduleTitle}, because it connects directly to your current learning context.` : undefined,
      steps: [
        'Review one short explanation first.',
        'Do one practice item immediately after reading.',
        'Ask me to explain the mistake pattern if you get stuck.',
      ],
      followUps: ['Recommend the best next resource', 'Build a plan for my weak area'],
    });
  }

  private buildProgressResponse(
    insights: LearnerInsights,
    selectedCourse?: Course,
    currentModule?: Course['modules'][number],
  ): string {
    const scoreDelta = insights.weeklyAverageScore - insights.previousWeeklyAverageScore;
    const hoursDelta = Number((insights.weeklyStudyHours - insights.previousWeeklyStudyHours).toFixed(1));

    return this.assembleResponse({
      headline: 'Progress analysis',
      summary: `You studied ${insights.weeklyStudyHours} hours this week with an average score of ${insights.weeklyAverageScore}%.`,
      keyPoints: [
        `Score trend: ${scoreDelta >= 0 ? '+' : '-'}${Math.abs(scoreDelta)} points versus last week`,
        `Study-hour trend: ${hoursDelta >= 0 ? '+' : ''}${hoursDelta} hours`,
        `Study consistency: ${insights.studyConsistency}% over the last two weeks`,
      ],
      analytics: `Strongest subject: ${insights.strongestSubject}. Best review target: ${insights.focusSubject}. ${currentModule ? `Current lesson focus: ${currentModule.title}.` : ''}`,
      steps: [
        selectedCourse ? `Continue ${selectedCourse.title} for the best near-term progress gain.` : 'Stay with your active course for your next session.',
        'Use one short practice block before your next quiz.',
        'Ask me for a study plan if you want this turned into a schedule.',
      ],
      followUps: this.buildFollowUpSuggestions(selectedCourse?.title, selectedCourse, 'progress'),
    });
  }

  private buildStudyPlanResponse(
    selectedCourse: Course | undefined,
    currentModule: Course['modules'][number] | undefined,
    relevant: KnowledgeItem[],
    insights: LearnerInsights,
  ): string {
    const topic = relevant[0];
    const studyTarget = currentModule?.title ?? selectedCourse?.title ?? topic?.moduleTitle ?? 'your topic';
    const keyIdeas = topic?.keyPoints.slice(0, 3) ?? ['main concept', 'one example', 'one common mistake'];

    return this.assembleResponse({
      headline: `Professional study plan for ${studyTarget}`,
      summary: 'This plan balances understanding, recall, and practice instead of only reading.',
      keyPoints: keyIdeas,
      steps: [
        'Minute 1-5: review the core definition and say it in your own words.',
        'Minute 6-12: study one explanation and one worked example.',
        'Minute 13-17: answer one practice question without notes.',
        'Minute 18-20: summarize what you learned and identify one weak spot.',
      ],
      analytics: `Your current study consistency is ${insights.studyConsistency}%, so short repeatable sessions will help more than one long session.`,
      followUps: this.buildFollowUpSuggestions(selectedCourse?.title, selectedCourse, 'plan'),
    });
  }

  private buildRecommendationResponse(
    courses: Course[],
    selectedCourse: Course | undefined,
    currentModule: Course['modules'][number] | undefined,
    insights: LearnerInsights,
  ): string {
    const nextCourse = courses.find((course) => course.id === insights.currentFocusCourseId) ?? selectedCourse ?? courses.find((course) => course.enrolled);
    const recommendation = insights.recommendations[0] ?? 'Continue with short, regular practice.';

    return this.assembleResponse({
      headline: 'Recommended next action',
      summary: recommendation,
      keyPoints: [
        nextCourse ? `Best course focus: ${nextCourse.title}` : 'Stay with your active course',
        currentModule ? `Best lesson focus: ${currentModule.title}` : 'Continue your next incomplete lesson',
        `Best subject to reinforce: ${insights.focusSubject}`,
      ],
      steps: [
        'Open one explanation resource for the selected lesson.',
        'Take one short quiz or practice set after reviewing it.',
        'Ask me for a checklist if you want this broken into smaller actions.',
      ],
      followUps: ['Build today’s checklist', 'Recommend a resource for that action'],
    });
  }

  private buildTeachingResponse(
    prompt: string,
    relevant: KnowledgeItem[],
    courses: Course[],
    selectedCourse: Course | undefined,
    currentModule: Course['modules'][number] | undefined,
    user: User,
    insights: LearnerInsights,
  ): string {
    const items = relevant.length > 0 ? relevant : this.buildKnowledge(courses).slice(0, 2);
    const lead = items[0];
    const support = items[1];

    if (!lead) {
      return this.assembleResponse({
        headline: `Help with “${prompt}”`,
        summary: `${user.name}, start with the definition, connect it to one example, then test yourself with one quick question.`,
        steps: ['Ask for a worked example.', 'Ask for a quiz question.', 'Ask me to simplify the explanation.'],
      });
    }

    return this.assembleResponse({
      headline: lead.title,
      summary: lead.simpleSummary,
      keyPoints: [
        ...lead.keyPoints.slice(0, 3),
        support ? `Connection: ${support.moduleTitle} also matters because ${support.simpleSummary.toLowerCase()}.` : '',
      ].filter(Boolean),
      example: `Use ${lead.moduleTitle.toLowerCase()} in one real case, then explain what changes and why.`,
      analytics: `This matters now because it supports your progress in ${insights.focusSubject}.${selectedCourse ? ` It is also directly relevant to ${selectedCourse.title}.` : ''}${currentModule ? ` Your current lesson is ${currentModule.title}.` : ''}`,
      steps: [
        'Review the explanation once without notes.',
        'Write one sentence that explains the main idea in your own words.',
        'Ask for a quiz, worked example, or simplified recap next.',
      ],
      resource: this.describeResource(this.pickBestResource(items, selectedCourse)),
      followUps: this.buildFollowUpSuggestions(lead.moduleTitle, selectedCourse, 'default'),
    });
  }

  private pickBestResource(relevant: KnowledgeItem[], selectedCourse?: Course): LearningResource | undefined {
    const fromTopic = relevant.flatMap((item) => item.resources)[0];
    if (fromTopic) {
      return fromTopic;
    }

    return selectedCourse
      ? [...selectedCourse.resources, ...selectedCourse.modules.flatMap((module) => module.resources)][0]
      : undefined;
  }

  private describeResource(resource?: LearningResource): string | undefined {
    if (!resource) {
      return undefined;
    }

    return `${resource.title} — ${resource.description}${resource.duration ? ` (${resource.duration})` : ''}${resource.accessibleNote ? `, ${resource.accessibleNote}` : ''}`;
  }

  private buildFollowUpSuggestions(
    topicTitle?: string,
    selectedCourse?: Course,
    variant: 'default' | 'resource' | 'progress' | 'plan' = 'default',
  ): string[] {
    if (variant === 'resource') {
      return [
        `Quiz me on ${topicTitle ?? selectedCourse?.title ?? 'this topic'}`,
        'Make a study plan from these resources',
        'Which resource should I start with first?',
      ];
    }

    if (variant === 'progress') {
      return [
        'Build a plan from my analytics',
        `What should I improve in ${selectedCourse?.title ?? 'my current course'}?`,
        'Recommend my next resource',
      ];
    }

    if (variant === 'plan') {
      return [
        'Shorten this into a 10-minute plan',
        'Turn this into a revision checklist',
        `Quiz me on ${topicTitle ?? selectedCourse?.title ?? 'this topic'}`,
      ];
    }

    return [
      `Give me a worked example for ${topicTitle ?? selectedCourse?.title ?? 'this topic'}`,
      'Simplify this explanation',
      'Quiz me on this topic',
    ];
  }

  private assembleResponse({
    headline,
    summary,
    keyPoints = [],
    steps = [],
    example,
    resource,
    analytics,
    followUps = [],
  }: {
    headline?: string;
    summary: string;
    keyPoints?: string[];
    steps?: string[];
    example?: string;
    resource?: string;
    analytics?: string;
    followUps?: string[];
  }): string {
    const sections: string[] = [];

    if (headline) {
      sections.push(headline);
    }

    sections.push(summary);

    if (keyPoints.length > 0) {
      sections.push(`Key points:\n${keyPoints.map((point) => `• ${point}`).join('\n')}`);
    }

    if (example) {
      sections.push(`Worked example:\n${example}`);
    }

    if (analytics) {
      sections.push(`Why this matters now:\n${analytics}`);
    }

    if (steps.length > 0) {
      sections.push(`Next best actions:\n${steps.map((step, index) => `${index + 1}. ${step}`).join('\n')}`);
    }

    if (resource) {
      sections.push(`Recommended resource:\n${resource}`);
    }

    if (followUps.length > 0) {
      sections.push(`Try asking next:\n${followUps.map((item) => `• ${item}`).join('\n')}`);
    }

    return sections.join('\n\n');
  }

  private formatForAccessibility(text: string, mode: AccessibilityMode | null): string {
    if (mode === 'dyslexia') {
      return text
        .replace(/• /g, '- ')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .join('\n\n');
    }

    if (mode === 'speech') {
      return `${text}\n\nQuick reply ideas: “Explain more”, “Give example”, “Summarize this”, or “Show resources”.`;
    }

    if (mode === 'hearing') {
      return `Text explanation:\n${text}`;
    }

    if (mode === 'blind') {
      return text
        .replace(/\n\n/g, '. Pause. ')
        .replace(/\n/g, '. ')
        .replace(/• /g, '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    return text;
  }

  private scoreRelevance(message: string, searchText: string): number {
    const words = message
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((word) => word.length > 2);

    return words.reduce((score, word) => score + (searchText.includes(word) ? 2 : 0), 0);
  }

  private buildKnowledge(courses: Course[]): KnowledgeItem[] {
    const quizzes = this.createQuizzes();
    return courses.flatMap((course) =>
      course.modules.map((module) => {
        const quizQuestions: Question[] = module.quizId ? quizzes[module.quizId]?.questions ?? [] : [];
        return {
          courseId: course.id,
          courseTitle: course.title,
          subject: course.subject,
          moduleTitle: module.title,
          title: `${course.title} — ${module.title}`,
          simpleSummary: module.content.split('. ')[0] ?? module.content,
          keyPoints: module.keyPoints,
          resources: [...module.resources, ...course.resources].slice(0, 4),
          questions: quizQuestions,
          searchText: `${course.title} ${course.subject} ${module.title} ${module.description} ${module.content} ${module.keyPoints.join(' ')}`.toLowerCase(),
        };
      }),
    );
  }

  private createMockUser(): User {
    return {
      id: '1',
      name: 'Alex Johnson',
      email: 'alex.johnson@email.com',
      avatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuB6pFHt1OYyz9EPovBU0teVky2yi4B7NCODhYNNEb9n6jj3o975d_lffxkTXGyGiVkuFLJ5fvx36jS2llvtY9W5a9iRdQquMWeo87XMi9FZKU0WQq-KWEfGDxPkXz2_HugEXWw_8X4qwPRC9PbzBbzDFHMdnh-oA-7Z_WOU0DMMLtPmmAU3xhKcGq88R_3kJeyYtG9g7IZQH5YoIM2gRTDDMdtHFEtjhdI45VOmv7hyU7EhR_i3Bpfc9ecCwxv25IP41ZAPNHwCU8g',
      points: 2850,
      streak: 12,
      totalStudyHours: 47,
      badges: [
        {
          id: 'badge-1',
          name: 'First Steps',
          description: 'Complete your first lesson',
          icon: 'star',
          earnedAt: new Date(Date.now() - 14 * 86400000).toISOString(),
        },
        {
          id: 'badge-2',
          name: 'Quiz Master',
          description: 'Score 80% or higher on 3 quizzes',
          icon: 'emoji_events',
          earnedAt: new Date(Date.now() - 8 * 86400000).toISOString(),
        },
        {
          id: 'badge-3',
          name: 'Streak Champion',
          description: 'Maintain a 7-day streak',
          icon: 'local_fire_department',
          earnedAt: new Date(Date.now() - 3 * 86400000).toISOString(),
        },
      ],
      accessibilityMode: null,
      highContrast: false,
      largeText: false,
      fontScale: 1,
      completedCourses: [],
      quizScores: [],
      createdAt: new Date(Date.now() - 45 * 86400000).toISOString(),
    };
  }

  private createMockCourses(): Course[] {
    const ecosystemsResources = [
      this.resource('eco-r1', 'Forest Food Web Explorer', 'article', 'Understand producers, consumers, and decomposers in a forest ecosystem.', 'https://www.nationalgeographic.org/encyclopedia/food-web/', '8 min', 'Readable article with diagrams.'),
      this.resource('eco-r2', 'Ecosystem Video Lesson', 'video', 'A captioned overview of food webs, trophic levels, and ecosystem balance.', 'https://www.khanacademy.org/science/high-school-biology/hs-ecology', '11 min', 'Closed captions, transcript support, and replay-friendly pacing.'),
      this.resource('eco-r3', 'Ecosystem Energy Practice', 'practice', 'Short practice questions on food chains and trophic levels.', 'https://www.khanacademy.org/science/high-school-biology/hs-ecology', '12 min', 'Interactive practice with text prompts.'),
      this.resource('eco-r4', 'Biome Notes Sheet', 'worksheet', 'Printable summary sheet for ecosystems and habitats.', 'https://www.ck12.org/biology/ecology/', '10 min', 'Good for screen magnifiers and printing.'),
      this.resource('eco-r5', 'Biodiversity and Stability Video', 'video', 'Visual explanation of how biodiversity helps ecosystems stay resilient.', 'https://www.bbc.co.uk/bitesize/topics/zbnnb9q', '7 min', 'Captions, subtitles, and short segments for easier review.'),
    ];

    const biologyResources = [
      this.resource('bio-r1', 'Cell Structure Guide', 'article', 'Clear guide to organelles and what each organelle does.', 'https://www.bbc.co.uk/bitesize/topics/znyycdm', '10 min', 'Chunked explanations with headings.'),
      this.resource('bio-r2', 'Photosynthesis Explained', 'video', 'A short explanation of how plants use sunlight to make food.', 'https://www.khanacademy.org/science/biology/photosynthesis-in-plants', '9 min', 'Closed captions and transcript support.'),
      this.resource('bio-r3', 'Cell Biology Practice', 'practice', 'Check your understanding with short biology questions.', 'https://www.ck12.org/biology/cell-biology/', '15 min', 'Works well with keyboard navigation.'),
      this.resource('bio-r4', 'Cellular Respiration Video Review', 'video', 'Captioned review of how cells release energy and make ATP.', 'https://www.khanacademy.org/science/ap-biology/cellular-energetics', '8 min', 'Captions, transcript, and playback-speed controls.'),
    ];

    const algebraResources = [
      this.resource('alg-r1', 'Algebra Basics Reference', 'article', 'Review variables, expressions, and solving equations.', 'https://www.khanacademy.org/math/algebra', '14 min', 'Great for step-by-step reading.'),
      this.resource('alg-r2', 'Solving Equations Video', 'video', 'Follow a worked example for one-step and two-step equations.', 'https://www.khanacademy.org/math/algebra/one-variable-linear-equations', '9 min', 'Closed captions, transcript, and pause-friendly worked examples.'),
      this.resource('alg-r3', 'Equation Practice Set', 'practice', 'Solve linear equations with guided hints.', 'https://www.mathsisfun.com/algebra/one-step-equations.html', '10 min', 'Simple page layout.'),
      this.resource('alg-r4', 'Printable Formula Review', 'worksheet', 'Handy overview of algebra rules and examples.', 'https://www.openstax.org/details/books/elementary-algebra-2e', '18 min', 'Download-friendly format.'),
    ];

    const chemistryResources = [
      this.resource('chem-r1', 'Atoms and Elements', 'article', 'Learn how atoms are structured and how the periodic table works.', 'https://www.khanacademy.org/science/chemistry/atomic-structure-and-properties', '15 min', 'Good text pacing for careful reading.'),
      this.resource('chem-r2', 'Chemical Bonds Intro', 'video', 'See how ionic and covalent bonds work.', 'https://www.bbc.co.uk/bitesize/topics/zsttfrd', '8 min', 'Captions available with concise visual explanations.'),
      this.resource('chem-r3', 'Balancing Equations Practice', 'practice', 'Try chemistry questions with instant feedback.', 'https://phet.colorado.edu/', '12 min', 'Interactive and visual.'),
      this.resource('chem-r4', 'Reaction Types Video Review', 'video', 'Captioned explanation of synthesis, decomposition, and combustion reactions.', 'https://www.khanacademy.org/science/chemistry/chemical-reactions-stoichiome', '9 min', 'Closed captions, transcript support, and clear step order.'),
    ];

    const physicsResources = [
      this.resource('phy-r1', 'Newton’s Laws Notes', 'article', 'A readable summary of force, motion, and inertia.', 'https://www.khanacademy.org/science/physics/forces-newtons-laws', '12 min', 'Simple structure and examples.'),
      this.resource('phy-r2', 'Energy and Motion Video', 'video', 'Watch energy types explained using motion examples.', 'https://www.ck12.org/physics/', '10 min', 'Supports caption-based review with replay-friendly pacing.'),
      this.resource('phy-r3', 'Wave Practice Lab', 'practice', 'Explore wave motion with guided simulations.', 'https://phet.colorado.edu/en/simulations/filter?subjects=physics', '15 min', 'Interactive controls with labels.'),
      this.resource('phy-r4', 'Forces in Action Video', 'video', 'A captioned lesson that compares balanced and unbalanced forces.', 'https://www.khanacademy.org/science/physics/forces-newtons-laws', '8 min', 'Closed captions, transcript support, and short chapter-style segments.'),
    ];

    const historyResources = [
      this.resource('his-r1', 'Primary Sources Starter', 'article', 'Learn how historians interpret letters, diaries, and records.', 'https://www.loc.gov/classroom-materials/', '11 min', 'Readable archival format.'),
      this.resource('his-r2', 'History Timeline Video', 'video', 'Captioned overview showing how timelines help connect cause and effect.', 'https://www.bbc.co.uk/history', '7 min', 'Captions, visual anchors, and slower pacing for note-taking.'),
      this.resource('his-r3', 'Timeline Builder', 'practice', 'Build a simple history timeline from key events.', 'https://www.bbc.co.uk/history', '9 min', 'Good for visual sequencing.'),
      this.resource('his-r4', 'Historical Thinking Guide', 'worksheet', 'A printable framework for cause and effect in history.', 'https://sheg.stanford.edu/history-lessons', '13 min', 'Clear questions and prompts.'),
    ];

    const literatureResources = [
      this.resource('lit-r1', 'Reading Strategies', 'article', 'Strategies for understanding fiction and nonfiction texts.', 'https://www.readwritethink.org/', '8 min', 'Helpful for structured reading.'),
      this.resource('lit-r2', 'Theme and Character Video', 'video', 'Short lesson on theme, conflict, and character growth.', 'https://www.khanacademy.org/humanities/grammar', '7 min', 'Captions available with transcript-friendly playback.'),
      this.resource('lit-r3', 'Vocabulary Builder', 'practice', 'Practice context clues and unfamiliar words.', 'https://www.vocabulary.com/', '12 min', 'Keyboard-friendly quizzes.'),
      this.resource('lit-r4', 'Close Reading Video Walkthrough', 'video', 'Captioned walkthrough of how to annotate and summarize a text.', 'https://www.readwritethink.org/', '8 min', 'Closed captions, transcript support, and short replayable segments.'),
    ];

    return [
      {
        id: 'ecosystems-basics',
        title: 'Ecosystems & Food Webs',
        subject: 'Environmental Science',
        description: 'Learn how living things interact, share energy, and depend on each other.',
        difficulty: 'Beginner',
        estimatedHours: 4,
        enrolled: true,
        progress: 75,
        color: 'tertiary',
        icon: 'eco',
        resources: ecosystemsResources,
        modules: [
          {
            id: 'eco-1',
            title: 'Introduction to Ecosystems',
            description: 'What an ecosystem is and why balance matters.',
            content: 'An ecosystem is a community of living organisms interacting with the non-living parts of their environment. Plants, animals, water, soil, air, and sunlight all work together in one connected system.',
            completed: true,
            order: 1,
            keyPoints: ['Ecosystems include living and non-living parts.', 'Each organism has a role.', 'Small changes can affect the whole system.'],
            resources: ecosystemsResources,
          },
          {
            id: 'eco-2',
            title: 'Producers and Consumers',
            description: 'Who makes food and who depends on it.',
            content: 'Producers make their own food using sunlight. Consumers get energy by eating plants or other animals, so they depend on producers to begin the flow of energy.',
            completed: true,
            order: 2,
            keyPoints: ['Plants are producers.', 'Herbivores eat producers.', 'Carnivores and omnivores depend on lower levels.'],
            quizId: 'ecosystems-quiz',
            resources: ecosystemsResources,
          },
          {
            id: 'eco-3',
            title: 'Food Webs',
            description: 'How multiple food chains connect.',
            content: 'A food web shows many connected feeding relationships in one habitat. It helps explain why one species disappearing can affect many others.',
            completed: true,
            order: 3,
            keyPoints: ['Food webs connect many food chains.', 'Energy moves from producers to consumers.', 'Strong biodiversity supports stability.'],
            resources: ecosystemsResources,
          },
          {
            id: 'eco-4',
            title: 'Decomposers and Nutrients',
            description: 'How ecosystems recycle matter.',
            content: 'Decomposers break down dead plants and animals. This returns nutrients to the soil so producers can use them again.',
            completed: false,
            order: 4,
            keyPoints: ['Decomposers recycle nutrients.', 'Matter cycles through ecosystems.', 'Healthy soil supports plant growth.'],
            resources: ecosystemsResources,
          },
        ],
      },
      {
        id: 'cell-biology',
        title: 'Cell Biology Fundamentals',
        subject: 'Biology',
        description: 'Explore cells, organelles, and the processes that keep living things alive.',
        difficulty: 'Beginner',
        estimatedHours: 6,
        enrolled: true,
        progress: 40,
        color: 'secondary',
        icon: 'biotech',
        resources: biologyResources,
        modules: [
          {
            id: 'bio-1',
            title: 'Cell Structure',
            description: 'Nucleus, membrane, mitochondria, and more.',
            content: 'Cells contain organelles that each do a specific job. The nucleus stores genetic information, the membrane controls what enters and leaves, and mitochondria help produce usable energy.',
            completed: true,
            order: 1,
            keyPoints: ['Organelles have special jobs.', 'Structure supports function.', 'The membrane helps maintain balance.'],
            resources: biologyResources,
          },
          {
            id: 'bio-2',
            title: 'Photosynthesis',
            description: 'How plants make food.',
            content: 'Photosynthesis is the process plants use to make glucose from sunlight, water, and carbon dioxide. Oxygen is released as a byproduct.',
            completed: false,
            order: 2,
            keyPoints: ['Plants use sunlight for energy.', 'Glucose stores energy.', 'Oxygen is released during the process.'],
            quizId: 'biology-quiz',
            resources: biologyResources,
          },
          {
            id: 'bio-3',
            title: 'Cellular Respiration',
            description: 'How cells release energy.',
            content: 'Cellular respiration breaks down glucose to make ATP, the energy currency cells use. This mainly happens in mitochondria.',
            completed: false,
            order: 3,
            keyPoints: ['ATP powers cell work.', 'Mitochondria are central to respiration.', 'Respiration releases stored energy.'],
            resources: biologyResources,
          },
          {
            id: 'bio-4',
            title: 'Cell Division',
            description: 'Growth, repair, and reproduction.',
            content: 'Cells divide to help organisms grow, repair damage, and reproduce. Mitosis makes similar cells while meiosis helps form sex cells.',
            completed: false,
            order: 4,
            keyPoints: ['Mitosis supports growth and repair.', 'Meiosis forms reproductive cells.', 'DNA must be copied accurately.'],
            resources: biologyResources,
          },
        ],
      },
      {
        id: 'algebra-basics',
        title: 'Algebra Essentials',
        subject: 'Mathematics',
        description: 'Build confidence with expressions, equations, and problem solving.',
        difficulty: 'Intermediate',
        estimatedHours: 8,
        enrolled: true,
        progress: 60,
        color: 'primary',
        icon: 'calculate',
        resources: algebraResources,
        modules: [
          {
            id: 'alg-1',
            title: 'Variables and Expressions',
            description: 'Representing unknown values clearly.',
            content: 'Variables stand for numbers we do not yet know. Expressions combine variables, numbers, and operations to show relationships.',
            completed: true,
            order: 1,
            keyPoints: ['Variables represent values.', 'Expressions do not have an equals sign.', 'Clear notation helps reasoning.'],
            resources: algebraResources,
          },
          {
            id: 'alg-2',
            title: 'Solving One-Step Equations',
            description: 'Undo operations to isolate the variable.',
            content: 'To solve an equation, reverse the operation affecting the variable. If the variable is being added to, subtract. If it is being multiplied, divide.',
            completed: true,
            order: 2,
            keyPoints: ['Do the same thing to both sides.', 'Use inverse operations.', 'Check the answer by substituting it back.'],
            quizId: 'algebra-quiz',
            resources: algebraResources,
          },
          {
            id: 'alg-3',
            title: 'Two-Step Equations',
            description: 'Work in the correct order.',
            content: 'Two-step equations require more than one inverse operation. Undo addition or subtraction first, then undo multiplication or division.',
            completed: true,
            order: 3,
            keyPoints: ['Follow the reverse order carefully.', 'Keep both sides balanced.', 'Write each step clearly.'],
            resources: algebraResources,
          },
          {
            id: 'alg-4',
            title: 'Linear Relationships',
            description: 'Connecting equations to graphs.',
            content: 'Linear relationships change at a constant rate. Their graphs are straight lines, and the slope shows how much one variable changes compared with another.',
            completed: false,
            order: 4,
            keyPoints: ['Slope shows rate of change.', 'Linear graphs form straight lines.', 'Tables, graphs, and equations are connected.'],
            resources: algebraResources,
          },
        ],
      },
      {
        id: 'chemistry-basics',
        title: 'Chemistry Fundamentals',
        subject: 'Chemistry',
        description: 'Understand atoms, elements, and how substances change.',
        difficulty: 'Intermediate',
        estimatedHours: 7,
        enrolled: false,
        progress: 0,
        color: 'secondary',
        icon: 'science',
        resources: chemistryResources,
        modules: [
          {
            id: 'chem-1',
            title: 'Atomic Structure',
            description: 'Protons, neutrons, and electrons.',
            content: 'Atoms are made of subatomic particles. Protons and neutrons are in the nucleus, and electrons move around the nucleus in energy levels.',
            completed: false,
            order: 1,
            keyPoints: ['The nucleus contains protons and neutrons.', 'Electrons occupy energy levels.', 'Atomic number identifies the element.'],
            resources: chemistryResources,
          },
          {
            id: 'chem-2',
            title: 'Periodic Table Patterns',
            description: 'Why elements are arranged in rows and columns.',
            content: 'The periodic table groups elements by atomic number and recurring properties. Elements in the same group often behave in similar ways.',
            completed: false,
            order: 2,
            keyPoints: ['Groups share properties.', 'Periods show increasing atomic number.', 'The table helps predict behavior.'],
            resources: chemistryResources,
          },
          {
            id: 'chem-3',
            title: 'Chemical Bonds',
            description: 'How atoms connect to form compounds.',
            content: 'Atoms bond to become more stable. Ionic bonds transfer electrons, while covalent bonds share electrons between atoms.',
            completed: false,
            order: 3,
            keyPoints: ['Stability drives bonding.', 'Ionic bonds transfer electrons.', 'Covalent bonds share electrons.'],
            resources: chemistryResources,
          },
        ],
      },
      {
        id: 'physics-basics',
        title: 'Physics Principles',
        subject: 'Physics',
        description: 'Study motion, forces, energy, and waves.',
        difficulty: 'Intermediate',
        estimatedHours: 9,
        enrolled: false,
        progress: 0,
        color: 'primary',
        icon: 'speed',
        resources: physicsResources,
        modules: [
          {
            id: 'phy-1',
            title: 'Newton’s Laws',
            description: 'How force changes motion.',
            content: 'Newton’s laws explain inertia, acceleration, and action-reaction pairs. Together they describe how forces influence movement.',
            completed: false,
            order: 1,
            keyPoints: ['Objects resist change in motion.', 'Force causes acceleration.', 'Actions and reactions come in pairs.'],
            resources: physicsResources,
          },
          {
            id: 'phy-2',
            title: 'Energy Forms',
            description: 'Kinetic, potential, and transfer.',
            content: 'Energy can be stored or moving. Kinetic energy depends on motion, while potential energy depends on position or condition.',
            completed: false,
            order: 2,
            keyPoints: ['Energy changes form.', 'Motion relates to kinetic energy.', 'Position can store energy.'],
            resources: physicsResources,
          },
          {
            id: 'phy-3',
            title: 'Waves and Sound',
            description: 'Patterns that transfer energy.',
            content: 'Waves transfer energy without moving matter overall. Sound is a wave that needs a medium such as air, water, or solid material.',
            completed: false,
            order: 3,
            keyPoints: ['Waves carry energy.', 'Sound needs a medium.', 'Frequency affects pitch.'],
            resources: physicsResources,
          },
        ],
      },
      {
        id: 'history-skills',
        title: 'Historical Thinking',
        subject: 'History',
        description: 'Build skills for reading sources and understanding cause and effect.',
        difficulty: 'Beginner',
        estimatedHours: 5,
        enrolled: false,
        progress: 0,
        color: 'neutral',
        icon: 'history_edu',
        resources: historyResources,
        modules: [
          {
            id: 'his-1',
            title: 'Primary and Secondary Sources',
            description: 'Knowing what kind of source you are reading.',
            content: 'Primary sources come from the time being studied, while secondary sources interpret those events later. Historians use both to build understanding.',
            completed: false,
            order: 1,
            keyPoints: ['Primary sources are direct evidence.', 'Secondary sources analyze evidence.', 'Both must be evaluated carefully.'],
            resources: historyResources,
          },
          {
            id: 'his-2',
            title: 'Cause and Effect',
            description: 'Understanding why events happen.',
            content: 'Historical events often have multiple causes and multiple consequences. Looking for short-term and long-term effects makes analysis stronger.',
            completed: false,
            order: 2,
            keyPoints: ['Events have layered causes.', 'Effects can be immediate or long-term.', 'Context matters.'],
            resources: historyResources,
          },
          {
            id: 'his-3',
            title: 'Timelines and Change Over Time',
            description: 'Tracking important shifts across years.',
            content: 'Timelines help organize events so patterns and turning points are easier to see. They support sequencing and comparisons across periods.',
            completed: false,
            order: 3,
            keyPoints: ['Timelines show sequence.', 'Turning points help interpretation.', 'Change over time reveals patterns.'],
            resources: historyResources,
          },
        ],
      },
      {
        id: 'literature-reading',
        title: 'Reading & Literature Skills',
        subject: 'Literature',
        description: 'Strengthen comprehension, vocabulary, and theme analysis.',
        difficulty: 'Beginner',
        estimatedHours: 5,
        enrolled: false,
        progress: 0,
        color: 'neutral',
        icon: 'menu_book',
        resources: literatureResources,
        modules: [
          {
            id: 'lit-1',
            title: 'Theme and Main Idea',
            description: 'What a text is mostly about.',
            content: 'The main idea tells what the text mostly says, while the theme is the deeper message or lesson the reader can take away.',
            completed: false,
            order: 1,
            keyPoints: ['Main idea explains content.', 'Theme explains the deeper message.', 'Evidence supports interpretation.'],
            resources: literatureResources,
          },
          {
            id: 'lit-2',
            title: 'Character and Conflict',
            description: 'Who is involved and what challenge they face.',
            content: 'Characters drive action in stories, and conflict creates movement and tension. Looking at choices and change helps readers interpret meaning.',
            completed: false,
            order: 2,
            keyPoints: ['Conflict drives plot.', 'Characters change over time.', 'Choices reveal motivation.'],
            resources: literatureResources,
          },
          {
            id: 'lit-3',
            title: 'Vocabulary in Context',
            description: 'Using surrounding clues to understand words.',
            content: 'Readers can use context clues, word parts, and sentence meaning to infer unfamiliar vocabulary without stopping every time.',
            completed: false,
            order: 3,
            keyPoints: ['Context clues support meaning.', 'Prefixes and suffixes help.', 'Re-reading improves accuracy.'],
            resources: literatureResources,
          },
        ],
      },
    ];
  }

  private createQuizzes(): Record<string, Quiz> {
    return {
      'ecosystems-quiz': {
        id: 'ecosystems-quiz',
        passingScore: 60,
        questions: [
          {
            id: 'eco-q1',
            question: 'Which of these organisms is considered a primary producer in a forest ecosystem?',
            options: ['Red Fox', 'Oak Tree', 'Earthworm', 'Grey Wolf'],
            correctAnswer: 1,
            explanation: 'Primary producers create their own food via photosynthesis. Oak trees are the base of many forest food chains.',
            difficulty: 'Easy',
          },
          {
            id: 'eco-q2',
            question: 'What do decomposers do in an ecosystem?',
            options: ['Hunt prey', 'Break down dead matter', 'Perform photosynthesis', 'Consume only live plants'],
            correctAnswer: 1,
            explanation: 'Decomposers recycle nutrients by breaking down dead plants and animals.',
            difficulty: 'Medium',
          },
          {
            id: 'eco-q3',
            question: 'Which is an example of a secondary consumer?',
            options: ['Grass', 'Rabbit', 'Fox', 'Mushroom'],
            correctAnswer: 2,
            explanation: 'A fox eats primary consumers such as rabbits, making it a secondary consumer.',
            difficulty: 'Medium',
          },
          {
            id: 'eco-q4',
            question: 'What is the flow of energy in an ecosystem called?',
            options: ['Water cycle', 'Carbon cycle', 'Food chain', 'Nitrogen cycle'],
            correctAnswer: 2,
            explanation: 'A food chain shows how energy moves from one organism to another.',
            difficulty: 'Easy',
          },
          {
            id: 'eco-q5',
            question: 'Biotic factors in an ecosystem include:',
            options: ['Temperature', 'Soil type', 'Living organisms', 'Sunlight'],
            correctAnswer: 2,
            explanation: 'Biotic factors are the living parts of an ecosystem, such as plants and animals.',
            difficulty: 'Easy',
          },
        ],
      },
      'biology-quiz': {
        id: 'biology-quiz',
        passingScore: 60,
        questions: [
          {
            id: 'bio-q1',
            question: 'What do plants use as their main energy source during photosynthesis?',
            options: ['Soil', 'Sunlight', 'Nitrogen gas', 'ATP from animals'],
            correctAnswer: 1,
            explanation: 'Plants capture sunlight and use it to drive the process of photosynthesis.',
            difficulty: 'Easy',
          },
          {
            id: 'bio-q2',
            question: 'Which gas do plants take in for photosynthesis?',
            options: ['Oxygen', 'Helium', 'Carbon dioxide', 'Hydrogen'],
            correctAnswer: 2,
            explanation: 'Plants take in carbon dioxide and use it to build glucose.',
            difficulty: 'Medium',
          },
          {
            id: 'bio-q3',
            question: 'Where does most cellular respiration happen in the cell?',
            options: ['Nucleus', 'Ribosome', 'Mitochondria', 'Cell wall'],
            correctAnswer: 2,
            explanation: 'Mitochondria are the main site of cellular respiration.',
            difficulty: 'Medium',
          },
          {
            id: 'bio-q4',
            question: 'What is ATP?',
            options: ['A kind of protein', 'A cell membrane', 'Usable energy for cells', 'A type of DNA'],
            correctAnswer: 2,
            explanation: 'ATP stores and transfers energy for cell activities.',
            difficulty: 'Medium',
          },
        ],
      },
      'algebra-quiz': {
        id: 'algebra-quiz',
        passingScore: 60,
        questions: [
          {
            id: 'alg-q1',
            question: 'If x + 4 = 9, what is x?',
            options: ['3', '4', '5', '13'],
            correctAnswer: 2,
            explanation: 'Subtract 4 from both sides. x = 5.',
            difficulty: 'Easy',
          },
          {
            id: 'alg-q2',
            question: 'Which operation undoes multiplication?',
            options: ['Addition', 'Subtraction', 'Division', 'Squaring'],
            correctAnswer: 2,
            explanation: 'Division is the inverse operation of multiplication.',
            difficulty: 'Easy',
          },
          {
            id: 'alg-q3',
            question: 'If 2x = 14, what is x?',
            options: ['5', '6', '7', '12'],
            correctAnswer: 2,
            explanation: 'Divide both sides by 2. x = 7.',
            difficulty: 'Medium',
          },
          {
            id: 'alg-q4',
            question: 'What does the slope of a line show?',
            options: ['The color of the graph', 'The rate of change', 'The x-intercept only', 'A random value'],
            correctAnswer: 1,
            explanation: 'Slope tells how much y changes when x changes.',
            difficulty: 'Medium',
          },
        ],
      },
    };
  }

  private createMockDailyChallenge(date: string): DailyChallenge {
    return {
      id: 'daily-1',
      date,
      question: 'What is the primary function of mitochondria?',
      options: ['Protein synthesis', 'Energy production (ATP)', 'DNA storage', 'Waste removal'],
      correctAnswer: 1,
      explanation: 'Mitochondria release usable energy for the cell through cellular respiration.',
      completed: false,
      reward: 25,
    };
  }

  private seedProgress(): ProgressData[] {
    const subjects = ['Biology', 'Environmental Science', 'Mathematics', 'Chemistry', 'Physics'];
    return Array.from({ length: 30 }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() - (29 - index));
      return {
        date: date.toISOString(),
        score: 62 + ((index * 3) % 28),
        hoursStudied: Number((0.8 + (index % 4) * 0.35).toFixed(1)),
        activity: index % 3 === 0 ? 'Completed practice questions' : index % 3 === 1 ? 'Reviewed course notes' : 'Finished an adaptive lesson',
        subject: subjects[index % subjects.length],
      };
    });
  }
}

type KnowledgeItem = {
  courseId: string;
  courseTitle: string;
  subject: string;
  moduleTitle: string;
  title: string;
  simpleSummary: string;
  keyPoints: string[];
  resources: LearningResource[];
  questions: Question[];
  searchText: string;
};

export const backend = new BackendService();
