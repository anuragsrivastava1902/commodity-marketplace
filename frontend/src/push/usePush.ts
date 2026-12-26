import { useCallback, useEffect, useState } from 'react';
import {
  currentLanguage,
  getBrowserSubscription,
  getPermission,
  isPushSupported,
  subscribeBrowser,
  toDevice,
} from './browserPush';
import {
  getPushConfig,
  isPushDeviceMine,
  removePushDevice,
  savePushDevice,
  sendTestPush,
} from './pushApi';

// What the person can do about alerts on THIS device:
//   loading      we are still finding out
//   unsupported  this browser cannot show push alerts
//   server-off   the server has no push keys
//   blocked      the browser has blocked us (nothing can be asked; the person must unblock)
//   off          alerts can be turned on
//   on           alerts come to this device
export type PushStatus = 'loading' | 'unsupported' | 'server-off' | 'blocked' | 'off' | 'on';

export type TurnOnResult = 'ok' | 'blocked' | 'dismissed' | 'failed';

export function usePush() {
  const [status, setStatus] = useState<PushStatus>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let cancelled = false;
    const set = (next: PushStatus) => {
      if (!cancelled) setStatus(next);
    };

    async function find() {
      if (!isPushSupported()) return set('unsupported');
      let config;
      try {
        config = await getPushConfig();
      } catch {
        // The server cannot be reached: the person can try later. Nothing is offered now.
        return set('server-off');
      }
      if (!config.enabled) return set('server-off');
      if (getPermission() === 'denied') return set('blocked');
      try {
        const subscription = getPermission() === 'granted' ? await getBrowserSubscription() : null;
        if (!subscription) return set('off');
        // On only when the server really has this device for this person.
        if (await isPushDeviceMine(subscription.endpoint)) return set('on');
        // A device that stayed behind from somebody else: remove it here.
        await subscription.unsubscribe();
      } catch {
        // Not sure: do not claim that alerts are on.
      }
      return set('off');
    }

    void find();
    return () => {
      cancelled = true;
    };
  }, []);

  const turnOn = useCallback(async (): Promise<TurnOnResult> => {
    setBusy(true);
    setError(null);
    try {
      const config = await getPushConfig();
      if (!config.enabled) {
        setStatus('server-off');
        return 'failed';
      }
      const asked = await subscribeBrowser(config.publicKey);
      if (asked.result === 'blocked') {
        setStatus('blocked');
        return 'blocked';
      }
      if (asked.result === 'dismissed') {
        setStatus('off');
        return 'dismissed';
      }
      try {
        await savePushDevice(toDevice(asked.subscription, currentLanguage()));
      } catch (problem) {
        // Not saved on the server: do not leave a browser subscription that nobody uses.
        await asked.subscription.unsubscribe().catch(() => undefined);
        throw problem;
      }
      setStatus('on');
      return 'ok';
    } catch (problem) {
      setError(problem);
      return 'failed';
    } finally {
      setBusy(false);
    }
  }, []);

  const turnOff = useCallback(async (): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const subscription = await getBrowserSubscription();
      if (subscription) {
        try {
          await removePushDevice(subscription.endpoint);
        } catch (problem) {
          // The server did not remove it. Keep the browser part, so the switch stays honest.
          setError(problem);
          return false;
        }
        await subscription.unsubscribe();
      }
      setStatus('off');
      return true;
    } catch (problem) {
      setError(problem);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const sendTest = useCallback(async (): Promise<number> => {
    setBusy(true);
    setError(null);
    try {
      return await sendTestPush();
    } catch (problem) {
      setError(problem);
      throw problem;
    } finally {
      setBusy(false);
    }
  }, []);

  return { status, busy, error, turnOn, turnOff, sendTest };
}
