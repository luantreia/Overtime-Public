import React from 'react';
import { Link } from 'react-router-dom';
import type { Anfitriona } from '../services/certamenService';

/** Quién recibe la edición, si no la organiza la dueña. */
const Anfitrionas: React.FC<{ lista?: Anfitriona[] }> = ({ lista }) => (lista?.length ? (
  <span className="text-xs text-slate-700">
    {lista.length > 1 ? 'Anfitrionas: ' : 'Anfitriona: '}
    {lista.map((a, i) => (
      <React.Fragment key={a._id}>
        {i ? ', ' : ''}
        <Link to={`/organizaciones/${a._id}`} className="font-semibold text-brand-700 hover:underline">{a.nombre}</Link>
      </React.Fragment>
    ))}
  </span>
) : null);

export default Anfitrionas;
