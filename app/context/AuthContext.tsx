'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  SessionProvider,
  getProviders,
  signIn as authSignIn,
  signOut as authSignOut,
  useSession,
} from 'next-auth/react';

import { postJson } from '@/app/lib/post';
import { useStore } from '@/app/lib/store';

/**
 * Client view of the Auth.js session.
 *
 * Presentation only: this decides what to *show*. Every read and write of user
 * data is authorized again on the server from the session cookie.
 */

interface AuthUser {
  id: string;
  email: string | null;
  name: string | null;
}

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  /** Whether Google sign-in is configured on the server. */
  googleEnabled: boolean;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signInWithGoogle: (redirectTo?: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

function AuthState({ children }: { children: React.ReactNode }) {
  const { data: session, status, update } = useSession();
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const router = useRouter();

  useEffect(() => {
    getProviders()
      .then((providers) => setGoogleEnabled(Boolean(providers?.google)))
      .catch(() => setGoogleEnabled(false));
  }, []);

  const user = useMemo<AuthUser | null>(() => {
    const sessionUser = session?.user;
    if (!sessionUser?.id) return null;
    return {
      id: sessionUser.id,
      email: sessionUser.email ?? null,
      name: sessionUser.name ?? null,
    };
  }, [session]);

  const signIn = async (email: string, password: string) => {
    const result = await authSignIn('credentials', {
      email,
      password,
      redirect: false,
    });
    if (result?.code === 'rate_limited') {
      throw new Error('Too many sign-in attempts. Please wait a few minutes and try again.');
    }
    if (result?.code === 'unavailable') {
      throw new Error('Sign-in is temporarily unavailable. Please try again shortly.');
    }
    if (!result || result.error) throw new Error('Incorrect email or password.');
    await update();
    router.refresh();
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    await postJson('/api/auth/signup', { email, password, full_name: fullName });
    await signIn(email, password);
  };

  const signInWithGoogle = async (redirectTo = '/') => {
    await authSignIn('google', { redirectTo });
  };

  // Once per tab per account, the guest bag joins the account's saved bag.
  useEffect(() => {
    if (!user) return;
    const key = `store-cart-merged:${user.id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch {
      /* storage unavailable: merging again is harmless */
    }
    void useStore.getState().mergeCartWithServer();
  }, [user]);

  const signOut = async () => {
    try {
      useStore.getState().resetLocal();
      await authSignOut({ redirect: false });
      router.push('/');
      router.refresh();
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  const refreshSession = async () => {
    await update();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading: status === 'loading',
        googleEnabled,
        signOut,
        refreshSession,
        signIn,
        signUp,
        signInWithGoogle,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <AuthState>{children}</AuthState>
    </SessionProvider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
