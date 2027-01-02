import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../app/providers/AuthContext';
import { useToast } from '../../../shared/components/Toast/ToastProvider';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { registrarEvento } from '../../../shared/observabilidad/medicion';
import { appDeRegistro, rutaInterna } from '../../../shared/utils/appsUrls';

const RegisterPage: React.FC = () => {
  usePageTitle('Registrarse');
  const { addToast } = useToast();
  const { register, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = rutaInterna(searchParams.get('redirect'));
  const redirectTo = redirect ?? '/';
  // Vino desde el login de otra app: al terminar vuelve a esa app, no a la home de Public.
  const appOrigen = appDeRegistro(searchParams.get('app'));
  // Pantalla de esa app donde estaba (por ejemplo, buscando su ficha).
  const volver = rutaInterna(searchParams.get('volver')) ?? '';
  const [formData, setFormData] = useState({
    nombre: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({
      ...prev,
      [e.target.name]: e.target.value
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (formData.password !== formData.confirmPassword) {
      setError('Las contraseñas no coinciden');
      setLoading(false);
      return;
    }

    // Validaciones según backend: mínimo 8, mayúscula, minúscula y número
    const password = formData.password;
    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres');
      setLoading(false);
      return;
    }
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
      setError('La contraseña debe incluir mayúscula, minúscula y número');
      setLoading(false);
      return;
    }

    try {
      // Registrar usuario
      await register(formData.nombre, formData.email, formData.password);
      registrarEvento('sign_up', { method: 'email' });

      addToast({
        type: 'success',
        title: 'Registro exitoso',
        message: 'Tu cuenta ha sido creada correctamente. ¡Bienvenido!'
      });

      if (!appOrigen) navigate(redirectTo);
    } catch (err: any) {
      let message = err?.message || 'Error al registrar usuario';
      // Si el backend devuelve errores de validación, mostrar el primero
      const details = err?.details;
      if (details && Array.isArray(details.errors) && details.errors.length > 0) {
        message = details.errors[0].message || message;
      }
      setError(message);
      addToast({
        type: 'error',
        title: 'Error en registro',
        message
      });
    } finally {
      setLoading(false);
    }
  };

  if (appOrigen && isAuthenticated) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
        <div role="status" className="w-full max-w-md rounded-3xl border border-white/10 bg-white/10 p-6 text-center sm:p-8 backdrop-blur">
          <img src="/logo.png" alt="Overtime" className="mx-auto mb-2 h-20 w-auto" />
          <h1 className="mt-2 text-xl font-semibold text-white">Tu cuenta está lista</h1>
          <p className="mt-2 text-sm text-slate-200/80">
            Sirve para todas las apps de Overtime.{' '}
            {appOrigen.compartida
              ? `Ya podés seguir en ${appOrigen.nombre}.`
              : `Entrá en ${appOrigen.nombre} con el mismo email y contraseña.`}
          </p>
          <a
            href={appOrigen.compartida ? `${appOrigen.url}${volver}` : `${appOrigen.url}/login`}
            className="mt-6 block w-full rounded-lg bg-brand-600 px-4 py-2 font-medium text-white hover:bg-brand-700"
          >
            Ir a {appOrigen.nombre}
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white/10 p-6 sm:p-8 backdrop-blur">
        <div className="mb-6 flex flex-col items-center">
          <img src="/logo.png" alt="Overtime Logo" className="h-20 w-auto mb-2" />
          <h1 className="mt-2 text-xl font-semibold text-white">Únete a Overtime</h1>
          <p className="text-center text-sm text-slate-200/80">
            {appOrigen
              ? `Con esta cuenta entrás a ${appOrigen.nombre} y a las demás apps`
              : 'Una sola cuenta para todas las apps de Overtime'}
          </p>
        </div>

        <form className="space-y-5" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="registerpage-nombre-completo" className="mb-1 block text-sm text-white">Nombre completo</label>
            <input id="registerpage-nombre-completo"
              className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-white placeholder-slate-300 focus:border-brand-500 focus:outline-none"
              type="text"
              name="nombre"
              autoComplete="name"
              value={formData.nombre}
              onChange={handleChange}
              required
              placeholder="Tu nombre completo"
            />
          </div>

          <div>
            <label htmlFor="registerpage-email" className="mb-1 block text-sm text-white">Email</label>
            <input id="registerpage-email"
              className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-white placeholder-slate-300 focus:border-brand-500 focus:outline-none"
              type="email"
              name="email"
              autoComplete="email"
              value={formData.email}
              onChange={handleChange}
              required
              placeholder="tu@email.com"
            />
          </div>

          <div>
            <label htmlFor="registerpage-contrasena" className="mb-1 block text-sm text-white">Contraseña</label>
            <input id="registerpage-contrasena"
              className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-white placeholder-slate-300 focus:border-brand-500 focus:outline-none"
              type="password"
              name="password"
              autoComplete="new-password"
              value={formData.password}
              onChange={handleChange}
              required
              aria-describedby="registerpage-contrasena-ayuda"
            />
            <p id="registerpage-contrasena-ayuda" className="mt-1 text-xs text-slate-200">
              Mínimo 8 caracteres, con mayúscula, minúscula y número.
            </p>
          </div>

          <div>
            <label htmlFor="registerpage-confirmar-contrasena" className="mb-1 block text-sm text-white">Confirmar contraseña</label>
            <input id="registerpage-confirmar-contrasena"
              className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-white placeholder-slate-300 focus:border-brand-500 focus:outline-none"
              type="password"
              name="confirmPassword"
              autoComplete="new-password"
              value={formData.confirmPassword}
              onChange={handleChange}
              required
              placeholder="Repite tu contraseña"
            />
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <button
            className="w-full rounded-lg bg-brand-600 px-4 py-2 font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            disabled={loading}
            type="submit"
          >
            {/* La cuenta se crea al instante: "solicitud" hacía pensar que había que esperar aprobación. */}
            {loading ? 'Creando cuenta…' : 'Crear cuenta'}
          </button>
          <p className="text-center text-xs text-slate-200">
            <a href="/privacidad" target="_blank" rel="noreferrer" className="underline">Cómo cuidamos tus datos<span className="sr-only"> (se abre en otra pestaña)</span></a>
          </p>
        </form>

        <div className="mt-6 text-center">
          <p className="text-sm text-slate-200/80">
            ¿Ya tienes cuenta?{' '}
            {appOrigen ? (
              <a href={`${appOrigen.url}/login`} className="text-brand-400 hover:text-brand-300 underline">
                Inicia sesión
              </a>
            ) : (
              <button
                type="button"
                onClick={() => navigate(redirect ? `/login?redirect=${encodeURIComponent(redirect)}` : '/login')}
                className="text-brand-400 hover:text-brand-300 underline"
              >
                Inicia sesión
              </button>
            )}
          </p>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;