import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  getMe,
  login as apiLogin,
  register as apiRegister,
  updateProfile as apiUpdateProfile,
} from '../api/mockApi';
import {
  setUnauthorizedHandler,
  TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
} from '../api/client';
import { useToast } from './ToastContext';

const AuthContext = createContext(null);

function readSessionUser() {
  try {
    const raw = sessionStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readSessionToken() {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeSession(token, user) {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
    if (user) {
      sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    } else {
      sessionStorage.removeItem(USER_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => readSessionToken());
  const [user, setUser] = useState(() => readSessionUser());
  const [initializing, setInitializing] = useState(() => Boolean(readSessionToken()));
  const { showToast } = useToast();

  const clearSession = useCallback(() => {
    writeSession(null, null);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
      showToast('Session expired, please log in again', 'warning');
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession, showToast]);

  useEffect(() => {
    let active = true;
    if (!token) {
      setInitializing(false);
      return undefined;
    }

    getMe()
      .then((freshUser) => {
        if (!active) return;
        setUser(freshUser);
        writeSession(token, freshUser);
      })
      .catch(() => {
        if (!active) return;
        clearSession();
      })
      .finally(() => {
        if (active) setInitializing(false);
      });

    return () => {
      active = false;
    };
    // Verify once on mount when a session token is restored
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = async ({ email, password }) => {
    const { accessToken, user: loggedIn } = await apiLogin({ email, password });
    writeSession(accessToken, loggedIn);
    setToken(accessToken);
    setUser(loggedIn);
    return loggedIn;
  };

  const register = async (payload) => {
    const { accessToken, user: created } = await apiRegister(payload);
    writeSession(accessToken, created);
    setToken(accessToken);
    setUser(created);
    return created;
  };

  const logout = () => {
    clearSession();
  };

  const saveProfile = async (patch) => {
    if (!user) return null;
    const updated = await apiUpdateProfile({
      fullName: patch.fullName ?? patch.name ?? user.fullName,
    });
    const merged = {
      ...user,
      ...updated,
      fullName: updated.fullName || user.fullName,
      name: updated.fullName || user.fullName,
      kitchenId: updated.kitchenId || user.kitchenId,
      kitchenName: updated.kitchenName || user.kitchenName,
      kitchen: updated.kitchenName || user.kitchenName,
    };
    setUser(merged);
    writeSession(token, merged);
    return merged;
  };

  const updateUserKitchen = useCallback(
    ({ name, joinCode }) => {
      setUser((prev) => {
        if (!prev) return prev;
        const next = {
          ...prev,
          kitchenName: name ?? prev.kitchenName,
          kitchen: name ?? prev.kitchen,
          joinCode: joinCode !== undefined ? joinCode : prev.joinCode,
        };
        writeSession(token, next);
        return next;
      });
    },
    [token]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        initializing,
        login,
        register,
        logout,
        saveProfile,
        updateUserKitchen,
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
