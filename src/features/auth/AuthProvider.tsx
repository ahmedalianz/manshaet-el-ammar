import { detachPushDevice } from '../notifications/device';
import { clearUserDrafts } from '../local/drafts';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  deleteUser,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  sendPasswordResetEmail,
  onIdTokenChanged,
  getIdTokenResult,
  reauthenticateWithCredential,
  updateProfile,
  type User,
} from '@firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from '@firebase/firestore';
import { auth } from '../../lib/firebase/auth';
import { db } from '../../lib/firebase/firestore';
import { firebaseConfigurationMessage } from '../../lib/firebase/config';
import { queryClient } from '../../lib/query-client';
import { requestAccountDataDeletion } from '../account/deleteAccount';
import { notifyClaimsChanged } from '../claims/useServiceClaims';
import { localDirectory } from '../local/LocalDirectory';
import {
  googleSignIn,
  googleSignOut,
  reauthenticateGoogle,
} from './googleSignIn';
import { authErrorMessage } from './errors';

type AuthState = {
  user: User | null;
  initializing: boolean;
  configured: boolean;
  error: string | null;
  isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  signInGoogle: () => Promise<boolean>;
  resetPassword: (email: string) => Promise<void>;
  deleteAccount: (options: {
    method: 'password' | 'google';
    password?: string;
  }) => Promise<{ deleted: boolean; deletedProviderIds: string[] }>;
};
const Context = createContext<AuthState | null>(null);
async function ensureProfile(user: User, name?: string) {
  if (!db) throw new Error('Firebase unavailable');
  const reference = doc(db, 'users', user.uid);
  const profile = await getDoc(reference);
  if (!profile.exists())
    await setDoc(reference, {
      displayName: name || user.displayName || 'مستخدم',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
}
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [initializing, setInitializing] = useState(Boolean(auth));
  const [isAdmin, setIsAdmin] = useState(false);
  const [error, setError] = useState<string | null>(
    auth ? null : firebaseConfigurationMessage,
  );
  useEffect(() => {
    if (!auth) return;
    let active = true;
    let version = 0;
    let previousUid = auth.currentUser?.uid;
    const clearReviewCache = () => {
      void queryClient.cancelQueries({ queryKey: ['reviews'] });
      void queryClient.cancelQueries({ queryKey: ['admin', 'reviews'] });
      queryClient.removeQueries({ queryKey: ['reviews'] });
      queryClient.removeQueries({ queryKey: ['admin', 'reviews'] });
    };
    const clearPreviousDrafts = (nextUid?: string) => {
      if (previousUid && previousUid !== nextUid) {
        void clearUserDrafts(previousUid).catch(() => {
          if (active)
            setError(
              'مش قادرين نمسح المسودات من الجهاز. جرّب تسجيل الدخول والخروج تاني.',
            );
        });
      }
      previousUid = nextUid;
    };
    const unsubscribe = onIdTokenChanged(
      auth,
      (nextUser) => {
        const currentVersion = ++version;
        if (previousUid !== nextUser?.uid) clearReviewCache();
        clearPreviousDrafts(nextUser?.uid);
        setUser(nextUser);
        setIsAdmin(false);
        if (!nextUser) {
          setInitializing(false);
          return;
        }
        setInitializing(true);
        void getIdTokenResult(nextUser)
          .then((token) => {
            if (active && version === currentVersion)
              setIsAdmin(token.claims.admin === true);
          })
          .catch((cause) => {
            if (active && version === currentVersion)
              setError(authErrorMessage(cause));
          })
          .finally(() => {
            if (active && version === currentVersion) setInitializing(false);
          });
      },
      (cause) => {
        if (active) {
          version += 1;
          clearReviewCache();
          clearPreviousDrafts();
          setUser(null);
          setIsAdmin(false);
          setInitializing(false);
          setError(authErrorMessage(cause));
        }
      },
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  const requireAuth = () => {
    if (!auth) throw new Error(firebaseConfigurationMessage);
    return auth;
  };
  const signIn = async (email: string, password: string) => {
    const credential = await signInWithEmailAndPassword(
      requireAuth(),
      email.trim(),
      password,
    );
    // Auth may succeed before a profile write. A later sign-in retries a missing profile.
    await ensureProfile(credential.user);
    setError(null);
  };
  const signInGoogle = async () => {
    const credential = await googleSignIn(requireAuth());
    if (!credential) return false;
    await ensureProfile(credential.user);
    setError(null);
    return true;
  };
  const register = async (name: string, email: string, password: string) => {
    const credential = await createUserWithEmailAndPassword(
      requireAuth(),
      email.trim(),
      password,
    );
    try {
      await updateProfile(credential.user, { displayName: name.trim() });
      await ensureProfile(credential.user, name.trim());
    } catch {
      throw Object.assign(new Error('Profile synchronization failed'), {
        code: 'auth/profile-sync-failed',
      });
    }
    setError(null);
  };
  const signOut = async () => {
    const client = requireAuth();
    if (client.currentUser) {
      try {
        await clearUserDrafts(client.currentUser.uid);
      } catch {
        throw Object.assign(new Error('Draft cleanup failed'), {
          code: 'local/draft-cleanup',
        });
      }
    }
    await detachPushDevice();
    await firebaseSignOut(client);
    setError(null);
  };
  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(requireAuth(), email.trim());
  };
  const deleteAccount: AuthState['deleteAccount'] = async (options) => {
    const client = requireAuth();
    const current = client.currentUser;
    if (!current) {
      throw Object.assign(new Error('Authentication required'), {
        code: 'unauthenticated',
      });
    }
    if (isAdmin) {
      throw Object.assign(new Error('Admin accounts cannot be deleted'), {
        code: 'account/admin-cannot-delete',
      });
    }
    if (options.method === 'password') {
      if (!current.email || !options.password) {
        throw Object.assign(new Error('Password required'), {
          code: 'auth/invalid-credential',
        });
      }
      await reauthenticateWithCredential(
        current,
        EmailAuthProvider.credential(current.email, options.password),
      );
    } else {
      const credential = await reauthenticateGoogle(current);
      if (!credential) {
        return { deleted: false, deletedProviderIds: [] };
      }
    }
    const { deletedProviderIds } = await requestAccountDataDeletion(current);
    for (const providerId of deletedProviderIds) {
      localDirectory.markUnavailable(providerId);
    }
    notifyClaimsChanged();
    void queryClient.invalidateQueries({ queryKey: ['public'] });
    await clearUserDrafts(current.uid).catch(() => {});
    await deleteUser(current);
    await googleSignOut().catch(() => {});
    setError(null);
    return { deleted: true, deletedProviderIds };
  };
  return (
    <Context.Provider
      value={{
        user,
        initializing,
        configured: Boolean(auth && db),
        error,
        isAdmin,
        signIn,
        register,
        signInGoogle,
        signOut,
        resetPassword,
        deleteAccount,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useAuth() {
  const value = useContext(Context);
  if (!value) throw new Error('AuthProvider is required');
  return value;
}
