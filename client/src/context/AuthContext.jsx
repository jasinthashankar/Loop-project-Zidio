import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initAuth = async () => {
      const token = localStorage.getItem('loop_token');
      if (token) {
        try {
          const res = await api.get('/auth/me');
          if (res.data.success) {
            setUser(res.data.data.user);
          }
        } catch (err) {
          console.error('Failed to load user session:', err);
          localStorage.removeItem('loop_token');
          setUser(null);
        }
      }
      setLoading(false);
    };

    initAuth();
  }, []);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    if (res.data.success) {
      const { token, user } = res.data.data;
      localStorage.setItem('loop_token', token);
      setUser(user);
      return user;
    }
  };

  const register = async (name, email, password, workspaceName) => {
    const res = await api.post('/auth/register', { name, email, password, workspaceName });
    if (res.data.success) {
      const { token, user } = res.data.data;
      localStorage.setItem('loop_token', token);
      setUser(user);
      return user;
    }
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (_) {}
    localStorage.removeItem('loop_token');
    setUser(null);
  };

  const updateProfile = async (name, email) => {
    const res = await api.put('/auth/profile', { name, email });
    if (res.data.success) {
      setUser(res.data.data.user);
      return res.data;
    }
  };

  const isAdmin = user?.role === 'ADMIN';
  const isAnalyst = user?.role === 'ANALYST' || user?.role === 'ADMIN';
  const isViewer = user?.role === 'VIEWER';

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        updateProfile,
        isAdmin,
        isAnalyst,
        isViewer,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
