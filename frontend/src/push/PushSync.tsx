import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth/AuthContext';
import { currentLanguage, getBrowserSubscription, getPermission, toDevice } from './browserPush';
import { isPushDeviceMine, savePushDevice } from './pushApi';

// Keeps this device honest, without a screen:
//  - when a person is logged in: if this browser holds an alert subscription that is NOT saved for
//    this person (it stayed behind from somebody else on a shared phone), it is removed here; if it
//    IS theirs, the server gets the keys and the language again (they can change);
//  - when the person changes the language: the saved language of this device is updated.
// A person who never turned alerts on costs nothing here: no subscription, no request.
async function syncDevice() {
  try {
    if (getPermission() !== 'granted') return;
    const subscription = await getBrowserSubscription();
    if (!subscription) return;
    if (await isPushDeviceMine(subscription.endpoint)) {
      await savePushDevice(toDevice(subscription, currentLanguage()));
    } else {
      await subscription.unsubscribe();
    }
  } catch {
    // Not important: it is tried again at the next start.
  }
}

export function PushSync() {
  const { status, user } = useAuth();
  const { i18n } = useTranslation();
  const userId = status === 'loggedIn' ? (user?.id ?? null) : null;

  useEffect(() => {
    if (userId) void syncDevice();
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    const onChange = () => void syncDevice();
    i18n.on('languageChanged', onChange);
    return () => i18n.off('languageChanged', onChange);
  }, [userId, i18n]);

  return null;
}
