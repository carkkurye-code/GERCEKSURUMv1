import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabaseCustomer, isSupabaseConfigured, isUUID, UserProfile } from '@/lib/supabase';
import { User } from '@supabase/supabase-js';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: any) => void;
          prompt: (momentListener?: (notification: any) => void) => void;
          renderButton?: (parent: HTMLElement, options: any) => void;
        };
      };
    };
  }
}

/**
 * Direct Google OAuth 2.0 Implicit Popup as a fallback when GIS One-Tap/Prompt is suppressed.
 * Opens authentication directly on accounts.google.com with zero Supabase Hosted OAuth redirects.
 */
const openGoogleOAuthPopup = (clientId: string): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') return reject(new Error('Pencere bileşeni bulunamadı.'));

    const redirectUri = window.location.origin;
    const nonce = Math.random().toString(36).substring(2);
    const scope = encodeURIComponent('openid profile email');
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=id_token&scope=${scope}&nonce=${nonce}&prompt=select_account`;

    const width = 500;
    const height = 600;
    const left = window.screenX + (window.innerWidth - width) / 2;
    const top = window.screenY + (window.innerHeight - height) / 2;

    const popup = window.open(
      authUrl,
      'google_direct_oauth',
      `width=${width},height=${height},left=${left},top=${top},scrollbars=yes,status=yes`
    );

    if (!popup) {
      return reject(new Error('Açılır pencere (popup) engellendi. Lütfen tarayıcı izinlerinizi kontrol edin.'));
    }

    const checkPopupInterval = setInterval(() => {
      try {
        if (popup.closed) {
          clearInterval(checkPopupInterval);
          reject(new Error('Google giriş penceresi kapatıldı.'));
          return;
        }

        const popupUrl = popup.location.href;
        if (popupUrl && popupUrl.startsWith(redirectUri)) {
          const hash = popup.location.hash;
          popup.close();
          clearInterval(checkPopupInterval);

          const params = new URLSearchParams(hash.replace(/^#/, ''));
          const idToken = params.get('id_token');
          if (idToken) {
            resolve(idToken);
          } else {
            reject(new Error('Google OAuth yanıtında id_token bulunamadı.'));
          }
        }
      } catch (e) {
        // Cross-origin access until popup redirects back to origin
      }
    }, 200);
  });
};

/**
 * Directly triggers Google Identity Services (GIS) / Google OAuth flow to acquire a Google ID Token.
 */
const acquireGoogleIdToken = (): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      return reject(new Error('Pencere bileşeni bulunamadı.'));
    }

    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '43567125632-3p2uri5kgb5inrjrq0vslla78mpjk79v.apps.googleusercontent.com';

    const handleCredentialResponse = (response: any) => {
      if (response && response.credential) {
        resolve(response.credential);
      } else {
        reject(new Error('Google kimlik doğrulamasından id_token alınamadı.'));
      }
    };

    const launchGis = () => {
      try {
        if (!window.google?.accounts?.id) {
          throw new Error('Google Identity Services SDK bulunamadı.');
        }

        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: handleCredentialResponse,
          auto_select: false,
          cancel_on_tap_outside: true,
        });

        window.google.accounts.id.prompt((notification: any) => {
          if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
            openGoogleOAuthPopup(clientId).then(resolve).catch(reject);
          }
        });
      } catch (err) {
        openGoogleOAuthPopup(clientId).then(resolve).catch(reject);
      }
    };

    if (window.google?.accounts?.id) {
      launchGis();
      return;
    }

    const existingScript = document.getElementById('google-gsi-client');
    if (existingScript) {
      existingScript.addEventListener('load', launchGis, { once: true });
    } else {
      const script = document.createElement('script');
      script.id = 'google-gsi-client';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = launchGis;
      script.onerror = () => {
        openGoogleOAuthPopup(clientId).then(resolve).catch(reject);
      };
      document.head.appendChild(script);
    }
  });
};

export type UserRole = 'customer' | 'partner' | 'assistant' | 'admin' | 'super_admin';

export interface CustomerAuthState {
  user: User | null;
  profile: UserProfile | null;
  role: UserRole;
  loading: boolean;
  error: string | null;
}

export type AuthState = CustomerAuthState;

export interface CustomerAuthContextType extends CustomerAuthState {
  signIn: (email: string, pass: string) => Promise<{ success: boolean; role?: UserRole; error?: string }>;
  signUp: (email: string, pass: string, role?: UserRole, metadata?: Record<string, any>) => Promise<{ success: boolean; user?: any; error?: string }>;
  signInWithGoogle: () => Promise<{ success: boolean; user?: any; profile?: UserProfile; error?: string }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<UserProfile | null>;
  hasRole: (allowedRoles: UserRole | UserRole[]) => boolean;
  getRedirectPath: (targetRole?: UserRole) => string;
}

const defaultContext: CustomerAuthContextType = {
  user: null,
  profile: null,
  role: 'customer',
  loading: true,
  error: null,
  signIn: async () => ({ success: false, error: 'Not initialized' }),
  signUp: async () => ({ success: false, error: 'Not initialized' }),
  signInWithGoogle: async () => ({ success: false, error: 'Not initialized' }),
  signOut: async () => {},
  refreshProfile: async () => null,
  hasRole: () => false,
  getRedirectPath: () => '/',
};

const CustomerAuthContext = createContext<CustomerAuthContextType>(defaultContext);

export const CustomerAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<UserRole>('customer');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchUserProfile = useCallback(async (authUser: User | null): Promise<UserProfile | null> => {
    if (!authUser) {
      setProfile(null);
      setRole('customer');
      return null;
    }

    let loadedProfile: UserProfile | null = null;

    if (isSupabaseConfigured && supabaseCustomer && authUser?.id && isUUID(authUser.id)) {
      try {
        const { data, error: profileErr } = await supabaseCustomer
          .from('profiles')
          .select('*')
          .eq('id', authUser.id)
          .maybeSingle();

        if (!profileErr && data) {
          const meta = authUser.user_metadata || {};
          const metaFullName = meta.full_name || meta.name;
          const metaAvatar = meta.avatar_url || meta.picture;

          let updatedName = data.full_name;
          let updatedAvatar = data.avatar_url;

          if ((!updatedName || updatedName === 'Kullanıcı') && metaFullName) {
            updatedName = metaFullName;
          }
          if (!updatedAvatar && metaAvatar) {
            updatedAvatar = metaAvatar;
          }

          if (updatedName !== data.full_name || updatedAvatar !== data.avatar_url) {
            await supabaseCustomer
              .from('profiles')
              .update({ full_name: updatedName, avatar_url: updatedAvatar })
              .eq('id', authUser.id);
          }

          loadedProfile = {
            id: data.id,
            email: data.email || authUser.email || '',
            full_name: updatedName || metaFullName || (authUser.email ? authUser.email.split('@')[0] : 'Kullanıcı'),
            phone: data.phone || meta.phone || '',
            role: (data.role as UserRole) || 'customer',
            is_admin: data.is_admin || data.role === 'admin' || data.role === 'super_admin',
            avatar_url: updatedAvatar || metaAvatar,
            partner_id: data.partner_id,
            assistant_id: data.assistant_id,
            created_at: data.created_at,
          };
        } else {
          // Profile does not exist in public.profiles table yet (e.g. first Google sign in)
          const meta = authUser.user_metadata || {};
          const fullName = meta.full_name || meta.name || (authUser.email ? authUser.email.split('@')[0] : 'Kullanıcı');
          const avatarUrl = meta.avatar_url || meta.picture || '';
          const metaRole = (meta.role as UserRole) || 'customer';

          const newProfile = {
            id: authUser.id,
            email: authUser.email || '',
            full_name: fullName,
            avatar_url: avatarUrl,
            role: metaRole,
            is_admin: false,
            created_at: new Date().toISOString(),
          };

          const { data: upserted, error: upsertErr } = await supabaseCustomer
            .from('profiles')
            .upsert(newProfile, { onConflict: 'id' })
            .select('*')
            .maybeSingle();

          if (!upsertErr && upserted) {
            loadedProfile = {
              id: upserted.id,
              email: upserted.email || authUser.email || '',
              full_name: upserted.full_name || fullName,
              phone: upserted.phone || '',
              role: (upserted.role as UserRole) || metaRole,
              is_admin: upserted.is_admin || false,
              avatar_url: upserted.avatar_url || avatarUrl,
              partner_id: upserted.partner_id,
              assistant_id: upserted.assistant_id,
              created_at: upserted.created_at,
            };
          } else if (upsertErr) {
            console.warn('Customer profile auto-creation warning:', upsertErr);
          }
        }
      } catch (err) {
        console.warn('Customer profiles table query fallback:', err);
      }
    }

    if (!loadedProfile) {
      const meta = authUser.user_metadata || {};
      const metaRole = (meta.role as UserRole) || 'customer';
      const isAdmin = authUser.email === 'admin@ugra.app' || meta.is_admin === true;
      const computedRole: UserRole = isAdmin ? 'admin' : metaRole;

      loadedProfile = {
        id: authUser.id,
        email: authUser.email || '',
        full_name: meta.full_name || meta.name || (authUser.email ? authUser.email.split('@')[0] : 'Kullanıcı'),
        avatar_url: meta.avatar_url || meta.picture || '',
        phone: meta.phone || '',
        role: computedRole,
        is_admin: isAdmin,
        created_at: authUser.created_at || new Date().toISOString(),
      };
    }

    setProfile(loadedProfile);
    setRole((loadedProfile.role as UserRole) || 'customer');
    return loadedProfile;
  }, []);

  useEffect(() => {
    let mounted = true;

    async function initAuth() {
      if (isSupabaseConfigured && supabaseCustomer) {
        try {
          // Check if arriving from OAuth redirect with token or code
          const hash = typeof window !== 'undefined' ? window.location.hash : '';
          const search = typeof window !== 'undefined' ? window.location.search : '';
          const hasOAuthParams = hash.includes('access_token=') || hash.includes('error=') || search.includes('code=');

          const { data: { session } } = await supabaseCustomer.auth.getSession();
          if (session?.user && mounted) {
            setUser(session.user);
            await fetchUserProfile(session.user);
          }

          // Clean up OAuth tokens / code from URL bar for direct seamless look
          if (hasOAuthParams && typeof window !== 'undefined' && window.history?.replaceState) {
            const cleanUrl = window.location.pathname + window.location.search.replace(/(\?|&)code=[^&]*/, '').replace(/^&/, '?');
            window.history.replaceState({}, document.title, cleanUrl || '/');
          }
        } catch (err: any) {
          console.error('Customer Auth initialization error:', err);
        } finally {
          if (mounted) setLoading(false);
        }

        const { data: authListener } = supabaseCustomer.auth.onAuthStateChange(async (event: string | null, session: any) => {
          if (!mounted) return;
          const currentUser = session?.user || null;
          setUser(currentUser);
          if (currentUser) {
            await fetchUserProfile(currentUser);
          } else {
            setProfile(null);
            setRole('customer');
          }
          setLoading(false);

          // Clean up address bar when signed in via OAuth callback
          if (event === 'SIGNED_IN' && typeof window !== 'undefined' && window.history?.replaceState) {
            if (window.location.hash.includes('access_token') || window.location.search.includes('code=')) {
              window.history.replaceState({}, document.title, window.location.pathname);
            }
          }
        });

        return () => {
          authListener?.subscription?.unsubscribe();
        };
      } else {
        if (mounted) setLoading(false);
      }
    }

    initAuth();

    return () => {
      mounted = false;
    };
  }, [fetchUserProfile]);

  const signIn = async (email: string, pass: string) => {
    setError(null);
    setLoading(true);

    try {
      if (isSupabaseConfigured && supabaseCustomer) {
        const { data, error: authErr } = await supabaseCustomer.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password: pass,
        });

        if (authErr) {
          setError(authErr.message);
          setLoading(false);
          return { success: false, error: authErr.message };
        }

        if (data?.user) {
          setUser(data.user);
          const userProf = await fetchUserProfile(data.user);
          setLoading(false);
          return {
            success: true,
            role: (userProf?.role as UserRole) || 'customer',
          };
        }
      } else {
        const mockRole: UserRole = 'customer';
        const mockUser: any = {
          id: 'mock-customer-id',
          email,
          user_metadata: { role: mockRole },
        };
        setUser(mockUser);
        setRole(mockRole);
        setProfile({
          id: 'mock-customer-id',
          email,
          full_name: email.split('@')[0],
          role: mockRole,
          is_admin: false,
          created_at: new Date().toISOString(),
        });
        setLoading(false);
        return { success: true, role: mockRole };
      }
    } catch (err: any) {
      const msg = err.message || 'Giriş yapılamadı.';
      setError(msg);
      setLoading(false);
      return { success: false, error: msg };
    }

    setLoading(false);
    return { success: false, error: 'Bilinmeyen hata' };
  };

  const signUp = async (email: string, pass: string, assignedRole: UserRole = 'customer', metadata: Record<string, any> = {}) => {
    setError(null);
    setLoading(true);

    try {
      if (isSupabaseConfigured && supabaseCustomer) {
        const { data, error: authErr } = await supabaseCustomer.auth.signUp({
          email: email.trim().toLowerCase(),
          password: pass,
          options: {
            data: {
              role: assignedRole,
              ...metadata,
            },
          },
        });

        if (authErr) {
          setError(authErr.message);
          setLoading(false);
          return { success: false, error: authErr.message };
        }

        if (data?.user) {
          setUser(data.user);
          await fetchUserProfile(data.user);
          setLoading(false);
          return { success: true, user: data.user };
        }
      } else {
        const mockUser: any = {
          id: 'mock-customer-' + Date.now(),
          email,
          user_metadata: { role: assignedRole, ...metadata },
        };
        setUser(mockUser);
        setRole(assignedRole);
        setProfile({
          id: mockUser.id,
          email,
          full_name: metadata.full_name || email.split('@')[0],
          phone: metadata.phone || '',
          role: assignedRole,
          is_admin: false,
          created_at: new Date().toISOString(),
        });
        setLoading(false);
        return { success: true, user: mockUser };
      }
    } catch (err: any) {
      const msg = err.message || 'Kayıt işlemi başarısız.';
      setError(msg);
      setLoading(false);
      return { success: false, error: msg };
    }

    setLoading(false);
    return { success: false, error: 'Kayıt gerçekleştirilemedi' };
  };

  const signInWithGoogle = async () => {
    setError(null);
    setLoading(true);

    try {
      if (!isSupabaseConfigured || !supabaseCustomer) {
        const errorMsg = 'Supabase bağlantısı henüz yapılandırılmamış.';
        setError(errorMsg);
        setLoading(false);
        return { success: false, error: errorMsg };
      }

      // 1. Directly acquire Google ID Token from Google (accounts.google.com)
      const googleIdToken = await acquireGoogleIdToken();

      if (!googleIdToken) {
        const msg = 'Google kimlik doğrulama tokenı alınamadı.';
        setError(msg);
        setLoading(false);
        return { success: false, error: msg };
      }

      // 2. Pass Google ID Token to Supabase Auth (signInWithIdToken)
      // Completely bypasses Supabase Hosted OAuth page (no *.supabase.co redirect)
      const { data, error: idTokenErr } = await supabaseCustomer.auth.signInWithIdToken({
        provider: 'google',
        token: googleIdToken,
      });

      if (idTokenErr) {
        console.error('Supabase Google ID Token giriş hatası:', idTokenErr);
        setError(idTokenErr.message);
        setLoading(false);
        return { success: false, error: idTokenErr.message };
      }

      if (data?.user) {
        setUser(data.user);
        await fetchUserProfile(data.user);
        setLoading(false);
        return { success: true, user: data.user };
      }

      setLoading(false);
      return { success: true };
    } catch (err: any) {
      const msg = err?.message || 'Google ile giriş yapılırken bir hata oluştu.';
      console.error('Google Auth istisnası:', err);
      setError(msg);
      setLoading(false);
      return { success: false, error: msg };
    }
  };

  const signOut = async () => {
    setLoading(true);
    if (isSupabaseConfigured && supabaseCustomer) {
      await supabaseCustomer.auth.signOut();
    }
    setUser(null);
    setProfile(null);
    setRole('customer');
    setLoading(false);
  };

  const refreshProfile = async () => {
    if (user) {
      return await fetchUserProfile(user);
    }
    return null;
  };

  const hasRole = (allowedRoles: UserRole | UserRole[]): boolean => {
    const rolesArr = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
    return rolesArr.includes(role);
  };

  const getRedirectPath = (targetRole?: UserRole): string => {
    const checkRole = targetRole || role;
    switch (checkRole) {
      case 'admin':
      case 'super_admin':
        return '/admin';
      case 'partner':
        return '/partner/dashboard';
      case 'assistant':
        return '/asistan';
      case 'customer':
      default:
        return '/';
    }
  };

  return (
    <CustomerAuthContext.Provider
      value={{
        user,
        profile,
        role,
        loading,
        error,
        signIn,
        signUp,
        signInWithGoogle,
        signOut,
        refreshProfile,
        hasRole,
        getRedirectPath,
      }}
    >
      {children}
    </CustomerAuthContext.Provider>
  );
};

export const useCustomerAuth = () => useContext(CustomerAuthContext);
