import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/lib/database.types';

export type AppRole = Database['public']['Tables']['users']['Row']['role'];

export type AppUser = {
  id: string;
  email: string;
  fullName: string;
  role: AppRole;
  isActive: boolean;
};

export type Permissions = {
  canView: boolean;
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canManageUsers: boolean;
};

export function permissionsForRole(role: AppRole | null, isActive: boolean): Permissions {
  if (!role || !isActive) return { canView: false, canAdd: false, canEdit: false, canDelete: false, canManageUsers: false };
  if (role === 'admin') return { canView: true, canAdd: true, canEdit: true, canDelete: true, canManageUsers: true };
  if (role === 'supervisor') return { canView: true, canAdd: true, canEdit: true, canDelete: false, canManageUsers: false };
  if (role === 'inventory_manager') return { canView: true, canAdd: true, canEdit: true, canDelete: false, canManageUsers: false };
  if (role === 'purchasing') return { canView: true, canAdd: false, canEdit: false, canDelete: false, canManageUsers: false };
  return { canView: true, canAdd: false, canEdit: false, canDelete: false, canManageUsers: false };
}

type AuthContextValue = {
  user: AppUser | null;
  permissions: Permissions;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  changePassword: (newPassword: string) => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

async function loadAppUser(session: Session | null): Promise<AppUser | null> {
  if (!session?.user) return null;
  const { data, error } = await supabase
    .from('users')
    .select('id, email, full_name_en, role, is_active')
    .eq('id', session.user.id)
    .maybeSingle();
  if (error || !data) return null;
  return {
    id: data.id,
    email: data.email,
    fullName: data.full_name_en,
    role: data.role,
    isActive: data.is_active,
  };
}

export function AuthContextProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const logSession = (entry: AppUser | null) => {
      if (!entry) return;
      void supabase.from('activity_log').insert({
        entity_type: 'auth',
        action: 'login',
        entity_label: entry.fullName || entry.email,
        detail_en: `Signed in as ${entry.email}`,
        detail_ar: `تم تسجيل الدخول بحساب ${entry.email}`,
      }).then(({ error: logError }) => { if (logError) console.error('session activity log failed', logError); });
    };

    void (async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const appUser = await loadAppUser(sessionData.session);
        if (cancelled) return;
        setUser(appUser);
        logSession(appUser);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      (async () => {
        if (event === 'SIGNED_OUT') {
          if (!cancelled) setUser(null);
          return;
        }
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
          const appUser = await loadAppUser(session);
          if (!cancelled) {
            setUser(appUser);
            if (event === 'SIGNED_IN') logSession(appUser);
          }
        }
      })();
    });

    return () => {
      cancelled = true;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    permissions: permissionsForRole(user?.role ?? null, user?.isActive ?? false),
    loading,
    signIn: async (email, password) => {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    signOut: async () => {
      await supabase.auth.signOut();
      setUser(null);
    },
    changePassword: async (newPassword) => {
      const { error } = await supabase.rpc('change_own_password', { p_new_password: newPassword });
      if (error) throw error;
    },
  }), [user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthContextProvider');
  return context;
}
