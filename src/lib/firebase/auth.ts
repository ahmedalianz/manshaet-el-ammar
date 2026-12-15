import {
  connectAuthEmulator,
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  inMemoryPersistence,
  browserPopupRedirectResolver,
  type Auth,
} from '@firebase/auth';
import {
  firebaseApp,
  firebaseEmulatorHost,
  useFirebaseEmulators,
} from './config';
function createBrowserAuth(): Auth | null {
  if (!firebaseApp) return null;
  try {
    return initializeAuth(firebaseApp, {
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
        inMemoryPersistence,
      ],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      error.code === 'auth/already-initialized'
    )
      return getAuth(firebaseApp);
    throw error;
  }
}
export const auth = createBrowserAuth();
const registry = globalThis as typeof globalThis & {
  __manshaetAuthEmulators?: WeakSet<Auth>;
};
const connected = (registry.__manshaetAuthEmulators ??= new WeakSet<Auth>());
if (auth && useFirebaseEmulators && !connected.has(auth)) {
  connectAuthEmulator(
    auth,
    `http://${firebaseEmulatorHost}:${process.env.EXPO_PUBLIC_FIREBASE_AUTH_EMULATOR_PORT || 9099}`,
  );
  connected.add(auth);
}
