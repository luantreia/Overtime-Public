import React from 'react';
import { PartidoCalendar } from '../../../../shared/components/PartidoCalendar';
import type { Partido } from '../../../partidos/services/partidoService';
import type { AgendaOrganizacion, EventoAgenda } from '../../services/afiliacionService';
import { cuandoEvento, cuandoSemanal, DIAS, Grupo } from './ActividadesOrganizacion';
import GrillaDelDia from './GrillaDelDia';
import { fechaParaAbrir } from './partidosOrganizacion';

type Agenda = Pick<AgendaOrganizacion, 'semanales' | 'eventos'>;

const DIA_MS = 86400000;
const pad = (n: number) => String(n).padStart(2, '0');
// En la hora de quien mira, igual que el horario que muestra `cuandoEvento`.
const clave = (f: Date) => `${f.getFullYear()}-${pad(f.getMonth() + 1)}-${pad(f.getDate())}`;

const dura = (e: EventoAgenda) => +new Date(e.fechaFin) - +new Date(e.fechaInicio);

/** Uno que termina de madrugada es de la noche en que arrancó; el que dura más de un día ocupa todos. */
const ocupa = (e: EventoAgenda, dia: string) => {
  const [inicio, fin] = [new Date(e.fechaInicio), new Date(e.fechaFin)];
  const ultimo = dura(e) > DIA_MS ? new Date(+fin - 1) : inicio;
  return dia >= clave(inicio) && dia <= clave(ultimo);
};

/** Las semanales van sólo de hoy en adelante: para atrás no se sabe si se hicieron. */
export const actividadesDelDia = ({ semanales, eventos }: Agenda, dia: string, ahora = new Date()): Agenda => ({
  eventos: eventos.filter((e) => ocupa(e, dia)),
  semanales: dia < clave(ahora) ? [] : semanales
    .filter((a) => DIAS.indexOf(a.diaSemana) === new Date(`${dia}T00:00:00Z`).getUTCDay())
    .sort((a, b) => a.horaInicio.localeCompare(b.horaInicio)),
});

/** El próximo partido o evento; si no hay, hoy (undefined) si queda algo vigente, o el último partido. */
export const fechaInicialAgenda = (partidos: Partido[], { semanales, eventos }: Agenda, ahora = Date.now()): Date | undefined => {
  const inicios = eventos.map((e) => +new Date(e.fechaInicio));
  if (inicios.some((f) => f < ahora)) return undefined; // hay uno en curso
  const proxima = Math.min(...inicios, ...partidos.map((p) => (p.fecha ? +new Date(p.fecha) : 0)).filter((f) => f >= ahora));
  if (Number.isFinite(proxima)) return new Date(proxima);
  return semanales.length ? undefined : fechaParaAbrir(partidos, ahora);
};

const CalendarioOrganizacion: React.FC<{ partidos: Partido[]; agenda: Agenda }> = ({ partidos, agenda }) => {
  const hayActividades = agenda.semanales.length + agenda.eventos.length > 0;
  return (
    <PartidoCalendar
      partidos={partidos}
      ajustado
      fechaInicial={fechaInicialAgenda(partidos, agenda)}
      actividadesDe={hayActividades ? (dia) => {
        const { eventos, semanales } = actividadesDelDia(agenda, dia);
        return [
          ...eventos.map((e) => ({ id: e._id, nombre: e.nombre })),
          ...semanales.map((a) => ({ id: a._id, nombre: a.nombre, hora: a.horaInicio })),
        ];
      } : undefined}
      renderActividades={(dia) => {
        const { eventos, semanales } = actividadesDelDia(agenda, dia);
        // Con una sola no hace falta grilla. Los eventos de varios días no tienen un horario de este día.
        const conHorario = [...eventos.filter((e) => dura(e) <= DIA_MS), ...semanales];
        const grilla = conHorario.length > 1;
        return (
          <>
            <Grupo titulo="Eventos" items={grilla ? eventos.filter((e) => dura(e) > DIA_MS) : eventos} cuando={cuandoEvento} />
            {grilla
              ? <GrillaDelDia key={dia} dia={dia} items={conHorario} />
              : <Grupo titulo="Todas las semanas" items={semanales} cuando={cuandoSemanal} dia={dia} />}
          </>
        );
      }}
    />
  );
};

export default CalendarioOrganizacion;
