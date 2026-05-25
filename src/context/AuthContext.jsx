import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../lib/api';
import { sanitizeText, isValidEmail, isValidName } from '../lib/validation';
import { supabase } from '../lib/supabase';

// Convert 24-character hex MongoDB ID to deterministic 36-character UUID
function mongoIdToUuid(mongoId) {
  if (!mongoId) return null;
  const idStr = mongoId.toString();
  if (idStr.length !== 24) return idStr;
  const p1 = idStr.substring(0, 8);
  const p2 = idStr.substring(8, 12);
  const p3 = idStr.substring(12, 16);
  const p4 = idStr.substring(16, 20);
  const p5 = idStr.substring(20, 24) + '00000000';
  return `${p1}-${p2}-${p3}-${p4}-${p5}`;
}

async function syncProfileToSupabase(user) {
  if (!user || !user._id) return;
  try {
    const userUuid = mongoIdToUuid(user._id);
    await supabase.from('profiles').upsert({
      id: userUuid,
      name: user.name,
      email: user.email,
      role: user.role || 'user',
      phone: user.phone_number || user.phone || '',
      updated_at: new Date().toISOString()
    });
  } catch (error) {
    console.error('[SupabaseSync] Failed to sync profile to Supabase:', error);
  }
}


const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);

  // Symmetrical mapper for address tagging & fields mapping
  const mapAddresses = (addrs) => {
    return (addrs || []).map(addr => {
      const type = addr.address_type || addr.label || 'home';
      return {
        id: addr.id || addr._id,
        _id: addr._id || addr.id,
        street: addr.street || addr.address_line1,
        city: addr.city,
        state: addr.state,
        country: addr.country || 'India',
        zip_code: addr.zip_code || addr.pincode,
        full_name: addr.full_name,
        phone: addr.phone,
        address_line1: addr.address_line1 || addr.street,
        address_line2: addr.address_line2 || '',
        pincode: addr.pincode || addr.zip_code,
        is_default: !!addr.is_default,
        address_type: type,
        label: type
      };
    });
  };

  // Sync session and profile on mount
  useEffect(() => {
    const initSession = async () => {
      const token = localStorage.getItem('auth_token');
      if (token) {
        try {
          const res = await api.get('/users/profile');
          if (res.success && res.data?.user) {
            setUser(res.data.user);
            setProfile(res.data.user);
            setAddresses(mapAddresses(res.data.user.addresses || []));
            syncProfileToSupabase(res.data.user);
          } else {
            // Server responded but session is invalid
            localStorage.removeItem('auth_token');
            localStorage.removeItem('refresh_token');
          }
        } catch (error) {
          const status = error.response?.status;
          // Only clear tokens on explicit auth service rejections.
          // The profile fetch returning 401 could be a transient service error,
          // not necessarily an auth failure. Keep the token and let the user retry.
          const isExplicitAuthError = error.response?.data?.error?.code === 'INVALID_TOKEN' || 
                                      error.response?.data?.error?.code === 'TOKEN_REVOKED';
          
          if (isExplicitAuthError) {
            localStorage.removeItem('auth_token');
            localStorage.removeItem('refresh_token');
          } else {
            // Any other error (including 401 from service issues) - keep token, restore user from token payload
            try {
              const payload = JSON.parse(atob(token.split('.')[1]));
              if (payload && payload.id) {
                const tempUser = {
                  _id: payload.id,
                  id: payload.id,
                  name: payload.name || '',
                  email: payload.email || '',
                  phone_number: payload.phone_number || '',
                  role: payload.role || 'user',
                };
                setUser(tempUser);
                setProfile(tempUser);
              }
            } catch (_) {
              console.warn('[AuthContext] Could not decode token payload for offline state.');
            }
            console.warn('[AuthContext] Service unavailable or transient error, keeping session token alive:', error.message);
          }
        }
      }
      setLoading(false);
    };

    initSession();

    // Event listener for global session expiration events (e.g. from axios interceptor)
    const handleSessionExpired = () => {
      setUser(null);
      setProfile(null);
      setAddresses([]);
    };

    window.addEventListener('auth_session_expired', handleSessionExpired);
    return () => window.removeEventListener('auth_session_expired', handleSessionExpired);
  }, []);

  // Standard legacy registration
  const register = async (name, email, password, phone) => {
    try {
      const sanitizedName = sanitizeText(name, 100);
      const sanitizedEmail = email.trim().toLowerCase();
      
      if (!isValidName(sanitizedName)) return { success: false, message: 'Enter a valid name' };
      if (!isValidEmail(sanitizedEmail)) return { success: false, message: 'Enter a valid email' };
      if (password.length < 6) return { success: false, message: 'Password must be at least 6 characters' };

      const res = await api.post('/auth/register', {
        name: sanitizedName,
        email: sanitizedEmail,
        password,
        phoneNumber: phone || undefined,
      });

      if (res.success && res.accessToken) {
        localStorage.setItem('auth_token', res.accessToken);
        if (res.refreshToken) {
          localStorage.setItem('refresh_token', res.refreshToken);
        }
        // Fetch full profile from user-service to ensure all fields (e.g. addresses) are fully loaded
        try {
          const profileRes = await api.get('/users/profile');
          if (profileRes.success && profileRes.data?.user) {
            setUser(profileRes.data.user);
            setProfile(profileRes.data.user);
            setAddresses(mapAddresses(profileRes.data.user.addresses || []));
            syncProfileToSupabase(profileRes.data.user);
            return { success: true };
          }
        } catch (profileErr) {
          console.warn('[AuthContext] Failed to fetch full profile after registration:', profileErr);
        }
        setUser(res.user);
        setProfile(res.user);
        setAddresses(mapAddresses(res.user.addresses || []));
        syncProfileToSupabase(res.user);
        return { success: true };
      }
      return { success: false, message: res.message || 'Registration failed' };
    } catch (error) {
      return { 
        success: false, 
        message: error.response?.data?.message || 'Registration failed' 
      };
    }
  };

  // Standard email/password login
  const login = async (email, password) => {
    try {
      const sanitizedEmail = email.trim().toLowerCase();
      if (!isValidEmail(sanitizedEmail)) return { success: false, message: 'Enter a valid email' };

      const res = await api.post('/auth/login', { email: sanitizedEmail, password });

      if (res.requires2FA) {
        return { success: true, requires2FA: true, preAuthToken: res.preAuthToken };
      }

      if (res.success && res.accessToken) {
        localStorage.setItem('auth_token', res.accessToken);
        if (res.refreshToken) {
          localStorage.setItem('refresh_token', res.refreshToken);
        }
        // Fetch full profile from user-service to ensure all fields (e.g. addresses) are fully loaded
        try {
          const profileRes = await api.get('/users/profile');
          if (profileRes.success && profileRes.data?.user) {
            setUser(profileRes.data.user);
            setProfile(profileRes.data.user);
            setAddresses(mapAddresses(profileRes.data.user.addresses || []));
            syncProfileToSupabase(profileRes.data.user);
            return { success: true, role: profileRes.data.user.role };
          }
        } catch (profileErr) {
          console.warn('[AuthContext] Failed to fetch full profile after login:', profileErr);
        }
        setUser(res.user);
        setProfile(res.user);
        setAddresses(mapAddresses(res.user.addresses || []));
        syncProfileToSupabase(res.user);
        return { success: true, role: res.user.role };
      }
      return { success: false, message: res.message || 'Login failed' };
    } catch (error) {
      return { 
        success: false, 
        message: error.response?.data?.message || 'Login failed' 
      };
    }
  };

  // Firebase Authentication with verified ID Token
  const loginWithFirebaseToken = async (idToken) => {
    try {
      const res = await api.post('/auth/firebase-login', { idToken });

      // Handle 2FA gate (user has TOTP enabled)
      if (res.requires2FA) {
        return { success: true, requires2FA: true, preAuthToken: res.preAuthToken };
      }

      if (res.success && res.accessToken) {
        localStorage.setItem('auth_token', res.accessToken);
        if (res.refreshToken) {
          localStorage.setItem('refresh_token', res.refreshToken);
        }
        // Fetch full profile from user-service to ensure all fields (e.g. addresses) are fully loaded
        try {
          const profileRes = await api.get('/users/profile');
          if (profileRes.success && profileRes.data?.user) {
            setUser(profileRes.data.user);
            setProfile(profileRes.data.user);
            setAddresses(mapAddresses(profileRes.data.user.addresses || []));
            syncProfileToSupabase(profileRes.data.user);
            return { success: true, role: profileRes.data.user.role };
          }
        } catch (profileErr) {
          console.warn('[AuthContext] Failed to fetch full profile after Firebase login:', profileErr);
        }
        setUser(res.user);
        setProfile(res.user);
        setAddresses(mapAddresses(res.user.addresses || []));
        syncProfileToSupabase(res.user);
        return { success: true, role: res.user.role };
      }
      return { success: false, message: res.message || 'Login failed' };
    } catch (error) {
      return { 
        success: false, 
        message: error.response?.data?.message || 'Login failed' 
      };
    }
  };

  // Logout session
  const logout = async () => {
    try {
      const refreshToken = localStorage.getItem('refresh_token');
      await api.post('/auth/logout', { refreshToken });
    } catch (error) {
      console.error('[AuthContext] Server logout failed:', error);
    } finally {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('refresh_token');
      setUser(null);
      setProfile(null);
      setAddresses([]);
    }
  };

  // Profile fields update
  const updateProfile = async (updates) => {
    try {
      const res = await api.put('/users/profile', updates);
      if (res.success && res.data?.user) {
        setUser(res.data.user);
        setProfile(res.data.user);
        setAddresses(mapAddresses(res.data.user.addresses || []));
        syncProfileToSupabase(res.data.user);
        return { success: true };
      }
      return { success: false, message: res.message || 'Update failed' };
    } catch (error) {
      return { 
        success: false, 
        message: error.response?.data?.message || 'Update failed' 
      };
    }
  };



  // Multi-Factor Authentication: Complete login verification using TOTP code
  const verify2FALogin = async (preAuthToken, code) => {
    try {
      const res = await api.post('/auth/2fa/verify-login', { preAuthToken, code });

      if (res.success && res.accessToken) {
        localStorage.setItem('auth_token', res.accessToken);
        if (res.refreshToken) {
          localStorage.setItem('refresh_token', res.refreshToken);
        }
        // Fetch full profile from user-service to ensure all fields (e.g. addresses) are fully loaded
        try {
          const profileRes = await api.get('/users/profile');
          if (profileRes.success && profileRes.data?.user) {
            setUser(profileRes.data.user);
            setProfile(profileRes.data.user);
            setAddresses(mapAddresses(profileRes.data.user.addresses || []));
            syncProfileToSupabase(profileRes.data.user);
            return { success: true, role: profileRes.data.user.role };
          }
        } catch (profileErr) {
          console.warn('[AuthContext] Failed to fetch full profile after 2FA verification:', profileErr);
        }
        setUser(res.user);
        setProfile(res.user);
        setAddresses(mapAddresses(res.user.addresses || []));
        syncProfileToSupabase(res.user);
        return { success: true, role: res.user.role };
      }
      return { success: false, message: res.message || 'MFA validation failed' };
    } catch (error) {
      return { 
        success: false, 
        message: error.response?.data?.error?.message || error.response?.data?.message || 'MFA validation failed' 
      };
    }
  };

  // Multi-Factor Authentication: Setup TOTP secret & QR Code URL
  const setup2FA = async () => {
    try {
      const res = await api.post('/auth/2fa/setup');
      if (res.success) {
        return { success: true, secret: res.secret, qrCodeUrl: res.qrCodeUrl };
      }
      return { success: false, message: res.message };
    } catch (error) {
      return { 
        success: false, 
        message: error.response?.data?.error?.message || error.response?.data?.message || 'MFA setup failed' 
      };
    }
  };

  // Multi-Factor Authentication: Enable TOTP verification
  const enable2FA = async (code) => {
    try {
      const res = await api.post('/auth/2fa/enable', { code });
      if (res.success) {
        setUser(res.user);
        setProfile(res.user);
        setAddresses(mapAddresses(res.user.addresses || []));
        syncProfileToSupabase(res.user);
        return { success: true, message: res.message };
      }
      return { success: false, message: res.message };
    } catch (error) {
      return { 
        success: false, 
        message: error.response?.data?.error?.message || error.response?.data?.message || 'MFA activation failed' 
      };
    }
  };

  // Multi-Factor Authentication: Disable TOTP verification
  const disable2FA = async () => {
    try {
      const res = await api.post('/auth/2fa/disable');
      if (res.success) {
        setUser(res.user);
        setProfile(res.user);
        setAddresses(mapAddresses(res.user.addresses || []));
        syncProfileToSupabase(res.user);
        return { success: true, message: res.message };
      }
      return { success: false, message: res.message };
    } catch (error) {
      return { 
        success: false, 
        message: error.response?.data?.error?.message || error.response?.data?.message || 'MFA deactivation failed' 
      };
    }
  };

  // Unified Address management: delegates changes directly to User profile update route
  const addAddress = async (address) => {
    try {
      const type = address.address_type || address.label || 'home';
      const newAddress = {
        street: address.street || address.address_line1,
        city: address.city,
        state: address.state,
        country: address.country || 'India',
        zip_code: address.zip_code || address.pincode,
        full_name: address.full_name,
        phone: address.phone,
        address_line1: address.address_line1 || address.street,
        address_line2: address.address_line2 || '',
        pincode: address.pincode || address.zip_code,
        label: type,
        is_default: !!address.is_default,
        address_type: type
      };

      let updatedAddresses = [...addresses];
      if (newAddress.is_default) {
        updatedAddresses = updatedAddresses.map(addr => ({ ...addr, is_default: false }));
      }
      updatedAddresses.push(newAddress);

      return await updateProfile({ addresses: updatedAddresses });
    } catch (error) {
      return { success: false, message: error.message || 'Failed to add address' };
    }
  };

  const updateAddress = async (id, updates) => {
    try {
      let updatedAddresses = addresses.map(addr => {
        const isTarget = addr._id === id || addr.id === id;
        if (isTarget) {
          const type = updates.address_type || updates.label || addr.address_type || addr.label || 'home';
          return {
            ...addr,
            ...updates,
            street: updates.street || updates.address_line1 || addr.street || addr.address_line1,
            city: updates.city || addr.city,
            state: updates.state || addr.state,
            country: updates.country || addr.country || 'India',
            zip_code: updates.zip_code || updates.pincode || addr.zip_code || addr.pincode,
            full_name: updates.full_name || addr.full_name,
            phone: updates.phone || addr.phone,
            address_line1: updates.address_line1 || updates.street || addr.address_line1 || addr.street,
            address_line2: updates.address_line2 !== undefined ? updates.address_line2 : addr.address_line2,
            pincode: updates.pincode || updates.zip_code || addr.pincode || addr.zip_code,
            is_default: updates.is_default !== undefined ? !!updates.is_default : !!addr.is_default,
            address_type: type,
            label: type
          };
        }
        if (updates.is_default) {
          return { ...addr, is_default: false };
        }
        return addr;
      });

      return await updateProfile({ addresses: updatedAddresses });
    } catch (error) {
      return { success: false, message: error.message || 'Failed to update address' };
    }
  };

  const deleteAddress = async (id) => {
    try {
      const updatedAddresses = addresses.filter(addr => addr._id !== id && addr.id !== id);
      return await updateProfile({ addresses: updatedAddresses });
    } catch (error) {
      return { success: false, message: error.message || 'Failed to delete address' };
    }
  };

  // Map backend user schema attributes to clean profile object
  const userInfo = profile
    ? {
        id: profile._id || profile.id,
        name: profile.name,
        email: profile.email,
        role: profile.role,
        phone: profile.phone_number || profile.phone,
        gender: profile.gender || 'male',
        altPhone: profile.altPhone || '',
        dob: profile.dob || '',
        avatar_url: profile.avatar_url || '',
        addresses: mapAddresses(profile.addresses || []),
        isActive: profile.isActive,
        two_factor_enabled: !!profile.two_factor_enabled,
      }
    : null;

  return (
    <AuthContext.Provider
      value={{
        user,
        profile: userInfo,
        addresses,
        loading,
        login,
        loginWithFirebaseToken,
        register,
        logout,
        updateProfile,

        verify2FALogin,
        setup2FA,
        enable2FA,
        disable2FA,
        addAddress,
        updateAddress,
        deleteAddress,
        isAuthenticated: !!user,
        isAdmin: userInfo?.role === 'admin',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
