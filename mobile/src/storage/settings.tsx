import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface AppSettings {
  haptics: boolean;
  highContrast: boolean;
  showLandmarks: boolean;
  keepScreenAwake: boolean;
  lowPowerMode: boolean;
  speechRate: number;
  speechVoiceIdentifier: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  haptics: true,
  highContrast: false,
  showLandmarks: true,
  keepScreenAwake: true,
  lowPowerMode: false,
  speechRate: 1,
  speechVoiceIdentifier: '',
};

const SETTINGS_KEY = 'clearsign:settings:v1';
interface SettingsContextValue {
  settings: AppSettings;
  loaded: boolean;
  updateSettings: (patch: Partial<AppSettings>) => void;
  clearLocalData: () => Promise<void>;
}
const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: React.PropsWithChildren) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(SETTINGS_KEY)
      .then((raw) => {
        if (mounted && raw) setSettings({ ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) });
      })
      .catch(() => undefined)
      .finally(() => { if (mounted) setLoaded(true); });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (loaded) void AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [loaded, settings]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((current) => ({ ...current, ...patch }));
  }, []);

  const clearLocalData = useCallback(async () => {
    const keys = await AsyncStorage.getAllKeys();
    const clearKeys = keys.filter((key) => key.startsWith('clearsign:'));
    if (clearKeys.length) await AsyncStorage.multiRemove(clearKeys);
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const value = useMemo(() => ({ settings, loaded, updateSettings, clearLocalData }), [settings, loaded, updateSettings, clearLocalData]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useAppSettings(): SettingsContextValue {
  const value = useContext(SettingsContext);
  if (!value) throw new Error('useAppSettings must be used inside SettingsProvider.');
  return value;
}
