import React from 'react';
import { useNavigate } from 'react-router-dom';

export const SinAcceso: React.FC = () => {
  const navigate = useNavigate();
  return (
    <div className="max-w-2xl mx-auto p-12 text-center space-y-4 bg-white rounded-2xl border border-gray-200 mt-16 shadow-sm">
      <p className="text-6xl font-extrabold text-[#050758]">404</p>
      <h2 className="text-2xl font-bold text-gray-900">Página no encontrada</h2>
      <p className="text-xs text-gray-500 max-w-md mx-auto">
        La página que estás buscando no existe, ha sido movida o no tienes autorización para visualizarla.
      </p>
      <div className="pt-4">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="bg-[#050758] hover:bg-[#090c7a] text-white text-xs font-bold px-6 py-3 rounded-xl transition cursor-pointer shadow-sm"
        >
          Regresar al inicio
        </button>
      </div>
    </div>
  );
};
