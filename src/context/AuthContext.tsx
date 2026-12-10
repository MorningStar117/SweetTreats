import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { UserProfile } from '../types';

interface SignUpParams {
  email: string;
  password: string;
  fullName: string;
  phone: string;
  deliveryAddress: string;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signUp: (params: SignUpParams) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error?: string }>;
  updatePassword: (password: string) => Promise<{ error?: string }>;
  refreshProfile: () => Promise<void>;
  updateProfile: (
    updates: Pick<UserProfile, 'full_name' | 'phone' | 'delivery_address'>
  ) => Promise<{ error?: string }>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (userId: string, fallbackEmail?: string) => {
    if (!isSupabaseConfigured) return;

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.warn('Error loading profile:', error.message);
      return;
    }

    if (data) {
      setProfile(data as UserProfile);
    } else {
      // Create profile row if user existed before schema trigger
      const { data: inserted } = await supabase
        .from('profiles')
        .insert({
          id: userId,
          email: fallbackEmail ?? '',
        })
        .select('*')
        .maybeSingle();
      if (inserted) {
        setProfile(inserted as UserProfile);
      }
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      if (!mounted) return;
      setSession(currentSession);
      if (currentSession?.user) {
        loadProfile(currentSession.user.id, currentSession.user.email).finally(() => {
          if (mounted) setLoading(false);
        });
      } else {
        setLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user) {
        loadProfile(nextSession.user.id, nextSession.user.email);
      } else {
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!isSupabaseConfigured) {
      return {
        error:
          'Supabase is not configured yet. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to your .env file.',
      };
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      if (/email.*not.*confirmed/i.test(error.message)) {
        return {
          error:
            'Email confirmation is enabled in Supabase. Disable Confirm email under Authentication > Providers > Email, then create or confirm this account.',
        };
      }
      return { error: error.message };
    }
    return {};
  }, []);

  const signUp = useCallback(async (params: SignUpParams) => {
    if (!isSupabaseConfigured) {
      return {
        error:
          'Supabase is not configured yet. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to your .env file.',
      };
    }

    const { data, error } = await supabase.auth.signUp({
      email: params.email.trim(),
      password: params.password,
      options: {
        data: {
          full_name: params.fullName.trim(),
          phone: params.phone.trim(),
          delivery_address: params.deliveryAddress.trim(),
        },
      },
    });

    if (error) return { error: error.message };

    if (data.user && !data.session) {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: params.email.trim(),
        password: params.password,
      });
      if (signInError) {
        if (/email.*not.*confirmed/i.test(signInError.message)) {
          return {
            error:
              'Email confirmation is enabled in Supabase. Disable Confirm email under Authentication > Providers > Email, then try again.',
          };
        }
        return { error: signInError.message };
      }
    }

    if (data.user) {
      await loadProfile(data.user.id, data.user.email);
    }

    return {};
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    await supabase.auth.signOut();
    setProfile(null);
    setSession(null);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    if (!isSupabaseConfigured) return { error: 'Supabase is not configured.' };
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    return error ? { error: error.message } : {};
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    if (!isSupabaseConfigured) return { error: 'Supabase is not configured.' };
    const { error } = await supabase.auth.updateUser({ password });
    return error ? { error: error.message } : {};
  }, []);

  const refreshProfile = useCallback(async () => {
    if (session?.user) {
      await loadProfile(session.user.id, session.user.email);
    }
  }, [session, loadProfile]);

  const updateProfile = useCallback(
    async (updates: Pick<UserProfile, 'full_name' | 'phone' | 'delivery_address'>) => {
      if (!session?.user) return { error: 'Not signed in' };

      const { data, error } = await supabase
        .from('profiles')
        .update({
          full_name: updates.full_name.trim(),
          phone: updates.phone.trim(),
          delivery_address: updates.delivery_address.trim(),
        })
        .eq('id', session.user.id)
        .select('*')
        .single();

      if (error) return { error: error.message };
      setProfile(data as UserProfile);
      return {};
    },
    [session]
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        loading,
        isAdmin: profile?.role === 'admin',
        signIn,
        signUp,
        signOut,
        resetPassword,
        updatePassword,
        refreshProfile,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
