// Portal builds: `VITE_PORTAL=crazygames npm run build` or `VITE_PORTAL=gamedistribution npm run build`.
// Both SDKs sit behind the arcade kit's `ads` interface (showMidgame / showRewarded), which the
// game only calls between games or when the player asks for a hint. On GitHub Pages it's a no-op.
import { setAds, setMuted, isMuted } from './kit/kit';

declare global {
  interface Window {
    CrazyGames?: { SDK: { init(): Promise<void>; ad: { requestAd(type: 'midgame' | 'rewarded', cb: { adStarted?(): void; adFinished?(): void; adError?(e: unknown): void }): void } } };
    gdsdk?: { showAd(type?: string): Promise<void> };
    GD_OPTIONS?: { gameId: string; onEvent(e: { name: string }): void };
  }
}

const load = (src: string) =>
  new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`failed to load ${src}`));
    document.head.append(s);
  });

export async function initPortal(): Promise<void> {
  const portal = import.meta.env.VITE_PORTAL as string | undefined;
  if (portal === 'crazygames') {
    await load('https://sdk.crazygames.com/crazygames-sdk-v3.js');
    await window.CrazyGames!.SDK.init();
    const run = (type: 'midgame' | 'rewarded') =>
      new Promise<boolean>((resolve) => {
        const wasMuted = isMuted();
        window.CrazyGames!.SDK.ad.requestAd(type, {
          adStarted: () => setMuted(true),
          adFinished: () => (setMuted(wasMuted), resolve(true)),
          adError: () => (setMuted(wasMuted), resolve(false)),
        });
      });
    setAds({ showMidgame: async () => void (await run('midgame')), showRewarded: () => run('rewarded') });
  } else if (portal === 'gamedistribution') {
    window.GD_OPTIONS = { gameId: import.meta.env.VITE_GD_GAME_ID ?? '', onEvent: () => {} };
    await load('https://html5.api.gamedistribution.com/main.min.js');
    setAds({
      showMidgame: async () => void (await window.gdsdk?.showAd().catch(() => {})),
      showRewarded: async () => {
        try {
          await window.gdsdk?.showAd('rewarded');
          return true;
        } catch {
          return false;
        }
      },
    });
  }
}
