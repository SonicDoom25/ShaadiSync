import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import type { UserProfile, Wedding } from '../types';

interface AppContextValue {
  user: UserProfile | null;
  weddings: Wedding[];
  activeWedding: Wedding | null;
  loadingAuth: boolean;
  loadingDemo: boolean;
  signInDemo: () => Promise<Wedding>;
  signInEmail: (email: string, password: string) => Promise<void>;
  registerAccount: (fullName: string, email: string, password: string, org?: string) => Promise<void>;
  signOut: () => void;
  selectWedding: (weddingId: string) => void;
  refreshWeddings: (preferredId?: string) => Promise<Wedding[]>;
  loadDemoWedding: () => Promise<Wedding>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [weddings, setWeddings] = useState<Wedding[]>([]);
  const [activeWeddingId, setActiveWeddingId] = useState<string | null>(() =>
    localStorage.getItem('shaadisync_active_wedding')
  );
  const [loadingAuth, setLoadingAuth] = useState<boolean>(true);
  const [loadingDemo, setLoadingDemo] = useState<boolean>(false);

  const refreshWeddings = useCallback(
    async (preferredId?: string): Promise<Wedding[]> => {
      const list = await api.listWeddings();
      setWeddings(list);
      const targetId = preferredId || activeWeddingId;
      if (targetId && list.some((w) => w.wedding_id === targetId)) {
        setActiveWeddingId(targetId);
        localStorage.setItem('shaadisync_active_wedding', targetId);
      } else if (list.length > 0) {
        setActiveWeddingId(list[0].wedding_id);
        localStorage.setItem('shaadisync_active_wedding', list[0].wedding_id);
      } else {
        setActiveWeddingId(null);
        localStorage.removeItem('shaadisync_active_wedding');
      }
      return list;
    },
    [activeWeddingId]
  );

  useEffect(() => {
    const token = localStorage.getItem('shaadisync_token');
    if (!token) {
      setLoadingAuth(false);
      return;
    }
    api
      .me()
      .then(async (u) => {
        setUser(u);
        await refreshWeddings();
      })
      .catch(() => {
        localStorage.removeItem('shaadisync_token');
        setUser(null);
      })
      .finally(() => setLoadingAuth(false));
  }, [refreshWeddings]);

  const signInEmail = useCallback(
    async (email: string, password: string) => {
      const res = await api.login(email, password);
      localStorage.setItem('shaadisync_token', res.access_token);
      setUser(res.user);
      await refreshWeddings();
    },
    [refreshWeddings]
  );

  const registerAccount = useCallback(
    async (fullName: string, email: string, password: string, org = '') => {
      const res = await api.register(fullName, email, password, org);
      localStorage.setItem('shaadisync_token', res.access_token);
      setUser(res.user);
      await refreshWeddings();
    },
    [refreshWeddings]
  );

  const loadDemoWedding = useCallback(async (): Promise<Wedding> => {
    setLoadingDemo(true);
    try {
      const w = await api.loadDemoWedding();
      await refreshWeddings(w.wedding_id);
      return w;
    } finally {
      setLoadingDemo(false);
    }
  }, [refreshWeddings]);

  const signInDemo = useCallback(async (): Promise<Wedding> => {
    setLoadingDemo(true);
    try {
      const res = await api.demoLogin();
      localStorage.setItem('shaadisync_token', res.access_token);
      setUser(res.user);
      const list = await api.listWeddings();
      if (list.length > 0) {
        const existingDemo = list.find((w) => w.is_demo) || list[0];
        setWeddings(list);
        setActiveWeddingId(existingDemo.wedding_id);
        localStorage.setItem('shaadisync_active_wedding', existingDemo.wedding_id);
        return existingDemo;
      }
      const demoWedding = await api.loadDemoWedding();
      await refreshWeddings(demoWedding.wedding_id);
      return demoWedding;
    } finally {
      setLoadingDemo(false);
    }
  }, [refreshWeddings]);

  const signOut = useCallback(() => {
    localStorage.removeItem('shaadisync_token');
    localStorage.removeItem('shaadisync_active_wedding');
    setUser(null);
    setWeddings([]);
    setActiveWeddingId(null);
  }, []);

  const selectWedding = useCallback((weddingId: string) => {
    setActiveWeddingId(weddingId);
    localStorage.setItem('shaadisync_active_wedding', weddingId);
  }, []);

  const activeWedding = weddings.find((w) => w.wedding_id === activeWeddingId) || null;

  return (
    <AppContext.Provider
      value={{
        user,
        weddings,
        activeWedding,
        loadingAuth,
        loadingDemo,
        signInDemo,
        signInEmail,
        registerAccount,
        signOut,
        selectWedding,
        refreshWeddings,
        loadDemoWedding,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
