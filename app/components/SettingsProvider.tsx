'use client';

import { createContext, useContext } from 'react';

import { DEFAULT_SETTINGS, type StoreSettings } from '@/app/lib/settings';

const SettingsContext = createContext<StoreSettings>(DEFAULT_SETTINGS);

/** The store's settings for client components; the root layout reads them on the server. */
export function SettingsProvider({
  settings,
  children,
}: {
  settings: StoreSettings;
  children: React.ReactNode;
}) {
  return <SettingsContext.Provider value={settings}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);
