import { confirmationRedirect } from '@/lib/onboarding';

import { useState, useEffect, createContext, useContext } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { DEMO_READONLY_MESSAGE, isDemoNow } from '@/lib/demoMode';
import { clearRecoveryMark } from '@/lib/passwordRecovery';

type AuthContextType = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<any>;
  signUp: (email: string, password: string, fullName?: string, companyName?: string, extra?: Record<string, unknown>) => Promise<any>;
  signOut: () => Promise<void>;
  signInWithOAuth: (provider: 'google' | 'github' | 'twitter', options?: any) => Promise<any>;
  resetPassword: (email: string) => Promise<{ error: any }>;
  /** opts.recovery: the reset page confirmed a recovery session from an emailed link (the only way a demo login may change it). */
  updatePassword: (password: string, opts?: { recovery?: boolean }) => Promise<{ error: any; othersSignedOut?: boolean }>;
  verify2FA: (email: string, code: string, isLogin: boolean) => Promise<{ error: any }>;
  sendVerificationCode: (email: string, type: 'verification' | 'login') => Promise<{ error: any, code?: string }>;
  
};

const AuthContext = createContext<AuthContextType | null>(null);

const normalizeAuthError = (error: unknown) => {
  const authError = error as { message?: unknown; status?: unknown; code?: unknown } | null;
  const message = typeof authError?.message === 'string' ? authError.message.trim() : '';
  const status = typeof authError?.status === 'number' ? authError.status : undefined;
  const code = typeof authError?.code === 'string' ? authError.code : '';

  if (status === 504 || code === 'request_timeout' || message === '{}' || message.toLowerCase().includes('deadline exceeded')) {
    return {
      code: 'email_delivery_timeout',
      message: 'Your request was received, but the confirmation email is taking longer than expected. Check your inbox and spam folder. If it does not arrive within one minute, try again.',
    };
  }

  return {
    code: code || 'signup_failed',
    message: message || 'We could not create your account. Please wait one minute and try again.',
  };
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Get current session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setSession(session);
      setLoading(false);
    });

    // Listen for changes
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setSession(session);
      setLoading(false);
    });

    return () => {
      subscription?.subscription.unsubscribe();
    };
  }, []);

  // Email + password sign-in
  const signIn = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password }); return { data, error: error ? normalizeAuthError(error) : null };
  };

  // Email + password sign-up
  // Phase 39b: `extra` = the free tool signed up from (signupSourceMetadata; no marketing choice), kept in the
  // sign-up details until marketing_consent_record_signup() records it after the first sign-in.
  const signUp = async (email: string, password: string, fullName?: string, companyName?: string, extra?: Record<string, unknown>) => {
    try {
      // Wait for the real result: abandoning early made created accounts look failed.
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: confirmationRedirect(window.location.origin, window.location.search),
          data: { full_name: fullName, company_name: companyName, ...(extra ?? {}) }
        }
      });

      if (error) {
        return {
          error: normalizeAuthError(error),
          needsVerification: false,
        };
      }

      // Email already registered: Supabase returns a user with no identities
      if (data.user && (data.user.identities?.length ?? 0) === 0) {
        return {
          error: { message: 'An account with this email already exists. Please sign in or reset your password.' },
          needsVerification: false,
        };
      }

      // New users are not signed in until they confirm their email, so the
      // confirmation link sent by the auth system is the verification step.
      return { error: null, needsVerification: false, needsEmailConfirmation: !data.session };
    } catch (err: unknown) {
      return {
        error: normalizeAuthError(err),
        needsVerification: false,
      };
    }
  };

  // Sign out
  const signOut = async () => {
    // Demo read-only: the demo login is shared, so sign out this device only (the default signs out every session).
    await supabase.auth.signOut(isDemoNow() ? { scope: 'local' } : undefined);
    setUser(null);
    setSession(null);
  };

  // OAuth (Google, GitHub, etc.)
  const signInWithOAuth = async (provider: 'google' | 'github' | 'twitter', options = {}) => {
    // Only force HTTPS for production, keep localhost as HTTP for development
    const redirectUrl = window.location.origin.includes('localhost') 
      ? window.location.origin 
      : window.location.origin.replace('http://', 'https://');
    return await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: redirectUrl + '/',
        ...options
      }
    });
  };

  // Reset password
  const resetPassword = async (email: string) => {
    // Only force HTTPS for production, keep localhost as HTTP for development
    const redirectUrl = window.location.origin.includes('localhost') 
      ? window.location.origin 
      : window.location.origin.replace('http://', 'https://');
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${redirectUrl}/reset-password`
    });
    return { error };
  };

  // Update password
  // Demo read-only: Supabase Auth is not covered by the database guard, so a plain demo session (Settings) is refused.
  // The one exception is a recovery session opened from a reset link emailed to the demo mailbox: ResetPassword passes
  // { recovery: true } only once it has verified that link. Owning the mailbox is a stronger proof than knowing the
  // shared password (which can call updateUser directly anyway), and it is the only way to rotate the demo password.
  // The password is passed straight to Supabase: never logged or stored.
  const updatePassword = async (password: string, opts?: { recovery?: boolean }) => {
    const demo = isDemoNow();
    if (demo && opts?.recovery !== true) return { error: { message: DEMO_READONLY_MESSAGE } };
    const { error } = await supabase.auth.updateUser({ password });
    if (error || !demo) return { error };
    // Demo rotated through the mailbox: end every other demo session, so anyone using the old password is signed out.
    let othersSignedOut = true;
    try {
      const res = await supabase.auth.signOut({ scope: 'others' });
      if (res?.error) othersSignedOut = false;
    } catch { othersSignedOut = false; }
    clearRecoveryMark();
    return { error: null, othersSignedOut };
  };

  // 2FA verification - delegated to secure edge function (table is no longer client-readable)
  const verify2FA = async (email: string, code: string, isLogin: boolean) => {
    try {
      const { data, error } = await supabase.functions.invoke('verify-2fa-code', {
        body: {
          email,
          code,
          code_type: isLogin ? 'login' : 'verification',
        },
      });

      if (error || !data?.success) {
        return { error: { message: data?.error || 'Invalid or expired verification code' } };
      }

      return { error: null };
    } catch (error: any) {
      return { error: { message: error.message || 'Verification failed' } };
    }
  };


  // Send verification code - server-side generates & stores the code securely
  const sendVerificationCode = async (email: string, type: 'verification' | 'login') => {
    try {
      const { error } = await supabase.functions.invoke('send-2fa-email', {
        body: {
          email,
          type,
          name: email.split('@')[0],
        },
      });

      if (error) {
        console.error('Error sending 2FA email:', error);
        return { error };
      }

      return { error: null };
    } catch (error: any) {
      console.error('Error in sendVerificationCode:', error);
      return { error: { message: error.message || 'Failed to send verification code' } };
    }
  };


  const value: AuthContextType = {
    user,
    session,
    loading,
    signIn,
    signUp,
    signOut,
    signInWithOAuth,
    resetPassword,
    updatePassword,
    verify2FA,
    sendVerificationCode,
    
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

/** The signed-in user, or null when there is none or no AuthProvider (never throws). */
export function useSignedInUser(): User | null {
  return useContext(AuthContext)?.user ?? null;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === null) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
