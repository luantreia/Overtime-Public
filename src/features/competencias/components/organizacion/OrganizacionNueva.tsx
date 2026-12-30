import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../../app/providers/AuthContext';
import { OrganizacionService, type MotivoReporte } from '../../services/organizacionService';

const MOTIVOS: [MotivoReporte, string][] = [
  ['se-hace-pasar', 'Se hace pasar por otra'],
  ['no-existe', 'No existe'],
  ['contenido', 'Tiene contenido ofensivo'],
];

export const EtiquetaNueva: React.FC = () => (
  <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-2xs font-bold text-amber-900">Nueva</span>
);

/** Qué quiere decir "Nueva" y cómo avisar si algo no está bien. */
const OrganizacionNueva: React.FC<{ organizacion: { id: string; oculta?: boolean } }> = ({ organizacion }) => {
  const { user } = useAuth();
  const [motivo, setMotivo] = useState<MotivoReporte | null>(null);
  const [estado, setEstado] = useState<'listo' | 'enviando' | 'enviado'>('listo');
  const [error, setError] = useState('');

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!motivo || estado !== 'listo') return;
    setEstado('enviando');
    setError('');
    try {
      await OrganizacionService.reportar(organizacion.id, motivo);
      setEstado('enviado');
    } catch (err) {
      setError((err as Error).message || 'No pudimos enviarlo. Probá de nuevo.');
      setEstado('listo');
    }
  };

  return (
    <div className="space-y-4 p-4 text-sm text-slate-700">
      <p>Se creó hace poco y todavía no la aceptó ninguna organización reconocida. Cuando una la afilie, esta marca desaparece.</p>
      {organizacion.oculta && <p>Varias personas la reportaron, por eso no aparece en los listados.</p>}
      {estado === 'enviado' ? (
        <p role="status" className="font-semibold text-slate-900">Gracias, recibimos tu reporte.</p>
      ) : user ? (
        <form onSubmit={(e) => void enviar(e)}>
          <fieldset>
            <legend className="font-semibold text-slate-900">¿Hay algo mal?</legend>
            {MOTIVOS.map(([valor, texto]) => (
              <label key={valor} className="flex min-h-[44px] items-center gap-3">
                <input type="radio" name="motivo" value={valor} checked={motivo === valor} onChange={() => setMotivo(valor)} className="h-5 w-5" />
                {texto}
              </label>
            ))}
          </fieldset>
          {error && <p role="alert" className="mb-2 text-red-700">{error}</p>}
          <button type="submit" disabled={!motivo || estado === 'enviando'} className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50">
            Reportar
          </button>
        </form>
      ) : (
        <p>¿Hay algo mal? <Link to={`/login?redirect=/organizaciones/${organizacion.id}`} className="font-semibold text-brand-700 underline">Entrá con tu cuenta</Link> para reportarla.</p>
      )}
    </div>
  );
};

export default OrganizacionNueva;
