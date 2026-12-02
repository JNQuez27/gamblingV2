import { useCallback, useEffect, useState } from 'react';
import { GAMBLING_APP_PRESETS } from '@/constants/gamblingApps';
import { getGamblingAppIcon } from '@/services/gamblingDetection.service';

// Site logos aren't on the device, so websites use a favicon service.
const faviconUrl = (domain: string) => `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;

export type GamblingLogo = { uri?: string; isSite: boolean };

// Logos for logged gambling apps/sites (used by the Home bell and Visit Logs):
// an installed app's real launcher icon (read on-device, no network), else the
// site's favicon. `names` = the appName values that need a logo.
export function useGamblingLogos(names: string[]) {
  const [appIcons, setAppIcons] = useState<Record<string, string>>({});
  const key = [...new Set(names)].sort().join('|');

  useEffect(() => {
    const pkgs = new Set<string>();
    for (const n of key ? key.split('|') : []) {
      const preset = GAMBLING_APP_PRESETS.find((p) => p.name === n);
      if (preset?.androidPackage) pkgs.add(preset.androidPackage);
    }
    const missing = [...pkgs].filter((p) => !(p in appIcons));
    if (missing.length === 0) return;
    const next: Record<string, string> = {};
    for (const p of missing) {
      const uri = getGamblingAppIcon(p);
      if (uri) next[p] = uri;
    }
    if (Object.keys(next).length) setAppIcons((prev) => ({ ...prev, ...next }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return useCallback(
    (appName: string): GamblingLogo => {
      const preset = GAMBLING_APP_PRESETS.find((p) => p.name === appName);
      const appLogo = preset?.androidPackage ? appIcons[preset.androidPackage] : undefined;
      const domain = appName.includes('.') ? appName : preset?.domains?.[0] ?? null;
      return { uri: appLogo ?? (domain ? faviconUrl(domain) : undefined), isSite: !appLogo && !!domain };
    },
    [appIcons],
  );
}
