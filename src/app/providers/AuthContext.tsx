import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { getAuthTokens, setAuthTokens } from '../../utils/apiClient';
import { getProfile } from '../../features/auth/services/authService';
import { Usuario } from '../../types';
import api from '../../shared/api/client';
import {
  alVolverALaApp,
  cerrarSesionCompartida,
  compartirSesion,
  reiniciarSiCambioLaCuenta,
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
  const usuarioActual = useRef<string | null>(null);
  usuarioActual.current = user?.id ?? null;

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
    if (reiniciarSiCambioLaCuenta(usuarioActual.current)) return resultado;
    if (resultado.tipo === 'abierta') setUserState(resultado.sesion.user);
    if (resultado.tipo === 'cerrada') setUserState(null);
    return resultado;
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
      // Primero de quién es la sesión: pudo cambiar la cuenta en otra app, y mostrar la guardada acá
      // dejaría ver los datos de la persona anterior.
      const { tipo } = await sincronizar();
      const { accessToken } = getAuthTokens();
      if (tipo === 'igual' && accessToken) {
        try {
          const profile = await getProfile();
          setUserState(profile);
        } catch (error) {
          console.error('Error restoring session:', error);
          setAuthTokens({ accessToken: null, refreshToken: null });
          setUserState(null);
        }
      }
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
