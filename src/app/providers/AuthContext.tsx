import React, { createContext, useContext, useState, useCallback } from 'react';
import { getAuthTokens, setAuthTokens } from '../../utils/apiClient';
import { getProfile } from '../../features/auth/services/authService';
import { Usuario } from '../../types';
import api from '../../shared/api/client';
import {
  alVolverALaApp,
  cerrarSesionCompartida,
  compartirSesion,
  sincronizarSesion,
} from '../../shared/utils/sesionCompartida';

interface AuthContextType {
  user: Usuario | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (user: Usuario, accessToken: string, refreshToken: string) => void;
  register: (nombre: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  setUser: (user: Usuario | null) => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUserState] = useState<Usuario | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const login = useCallback((userData: Usuario, accessToken: string, refreshToken: string) => {
    setUserState(userData);
    setAuthTokens({ accessToken, refreshToken });
    compartirSesion(refreshToken);
  }, []);

  const register = useCallback(async (nombre: string, email: string, password: string) => {
    const response = await api.register({ nombre, email, password });
    login(response.user, response.accessToken, response.refreshToken);
  }, [login]);

  const logout = useCallback(() => {
    setUserState(null);
    setAuthTokens({ accessToken: null, refreshToken: null });
    cerrarSesionCompartida();
  }, []);

  /** Toma la sesión abierta (o cerrada) desde otra app de Overtime. */
  const sincronizar = useCallback(async () => {
    const resultado = await sincronizarSesion<Usuario>();
    if (resultado.tipo === 'abierta') setUserState(resultado.sesion.user);
    if (resultado.tipo === 'cerrada') setUserState(null);
  }, []);

  const setUser = useCallback((userData: Usuario | null) => {
    setUserState(userData);
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const profile = await getProfile();
      setUserState(profile);
    } catch (error) {
      console.error('Failed to refresh profile', error);
      logout();
    }
  }, [logout]);

  React.useEffect(() => {
    const initAuth = async () => {
      const { accessToken } = getAuthTokens();
      let conSesion = false;
      if (accessToken) {
        try {
          const profile = await getProfile();
          setUserState(profile);
          conSesion = true;
        } catch (error) {
          console.error('Error restoring session:', error);
          setAuthTokens({ accessToken: null, refreshToken: null });
          setUserState(null);
        }
      }
      // Con sesión propia no se hace esperar a nadie; sin ella, puede haber una abierta en otra app.
      if (conSesion) setIsLoading(false);
      await sincronizar();
      setIsLoading(false);
    };

    void initAuth();
    return alVolverALaApp(() => void sincronizar());
  }, [sincronizar]);

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    register,
    logout,
    setUser,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
