export interface UserPreferences {
  highContrast: boolean;
  showPhraseView: boolean;
  speechRate: number;
  selectedVoiceURI: string;
  showLandmarksOverlay: boolean;
}

const PREFS_KEY = 'clearsign_local_prefs_v1';

export const DEFAULT_PREFERENCES: UserPreferences = {
  highContrast: false,
  showPhraseView: true,
  speechRate: 1.0,
  selectedVoiceURI: '',
  showLandmarksOverlay: true,
};

export function loadLocalPreferences(): UserPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    return { ...DEFAULT_PREFERENCES, ...(JSON.parse(raw) as Partial<UserPreferences>) };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function saveLocalPreferences(prefs: UserPreferences): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

export async function clearAllLocalData(): Promise<void> {
  try {
    window.localStorage.removeItem(PREFS_KEY);
    window.sessionStorage.clear();
  } catch {
    // Ignore storage restrictions
  }
  if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
    try {
      const dbs = await indexedDB.databases();
      for (const db of dbs) {
        if (db.name && db.name.startsWith('clearsign')) {
          indexedDB.deleteDatabase(db.name);
        }
      }
    } catch {
      // Ignore unsupported browser implementations
    }
  }
}
