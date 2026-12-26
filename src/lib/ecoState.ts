import type { AvatarConfig } from '../types/earthlytics';

export interface EcoPledgeEntry {
  id: string;
  name: string;
  department: string;
  pledge: string;
  createdAt: string;
}

export interface LocalEcoProgress {
  orbsFound: string[];
  visitedBuildings: string[];
  xp: number;
  streakDays: number;
  lastMissionDate: string;
  dailyCompletedToday: boolean;
  quizCompleted: boolean;
  quizBestScore: number;
  avatar: AvatarConfig;
  pledges: EcoPledgeEntry[];
}

const STORAGE_KEY = 'earthlytics_abbs_eco_progress_v1';

export const DEFAULT_AVATAR: AvatarConfig = {
  skinTone: '#d9a47a',
  hairColor: '#231f20',
  outfitColor: '#1b4d3a',
  accessory: 'leaf_cap',
};

const DEFAULT_PROGRESS: LocalEcoProgress = {
  orbsFound: [],
  visitedBuildings: ['rat'],
  xp: 80,
  streakDays: 3,
  lastMissionDate: '',
  dailyCompletedToday: false,
  quizCompleted: false,
  quizBestScore: 0,
  avatar: DEFAULT_AVATAR,
  pledges: [
    {
      id: 'p-seed-1',
      name: 'Ananya R.',
      department: 'ENV',
      pledge: 'I carry a reusable steel bottle around Aryabhata and Ratnam courtyard every day.',
      createdAt: '2026-12-18',
    },
    {
      id: 'p-seed-2',
      name: 'Karthik M.',
      department: 'CSE',
      pledge: 'Shutting down lab monitors and switching off classroom projectors before leaving.',
      createdAt: '2026-12-21',
    },
  ],
};

export function loadEcoProgress(): LocalEcoProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<LocalEcoProgress>;
    const today = new Date().toISOString().slice(0, 10);
    return {
      ...DEFAULT_PROGRESS,
      ...parsed,
      dailyCompletedToday: parsed.lastMissionDate === today ? Boolean(parsed.dailyCompletedToday) : false,
      avatar: { ...DEFAULT_AVATAR, ...(parsed.avatar ?? {}) },
      orbsFound: Array.isArray(parsed.orbsFound) ? parsed.orbsFound : [],
      visitedBuildings: Array.isArray(parsed.visitedBuildings) ? parsed.visitedBuildings : ['rat'],
      pledges: Array.isArray(parsed.pledges) && parsed.pledges.length > 0 ? parsed.pledges : DEFAULT_PROGRESS.pledges,
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function saveEcoProgress(progress: LocalEcoProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function computeLevel(xp: number): { level: number; currentXp: number; nextLevelXp: number; title: string } {
  const level = Math.floor(xp / 150) + 1;
  const currentXp = xp % 150;
  const titles = ['Seedling Scout', 'Courtyard Steward', 'Energy Watcher', 'Water Guardian', 'Campus Champion', 'Earthlytics Fellow'];
  return {
    level,
    currentXp,
    nextLevelXp: 150,
    title: titles[Math.min(level - 1, titles.length - 1)],
  };
}
