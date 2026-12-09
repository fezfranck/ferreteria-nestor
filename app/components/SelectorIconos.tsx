"use client";
import { useState } from "react";
import { GRUPOS_ICONOS, normalizarIcono } from "../lib/iconos";

interface Props {
  valor: string;
  onChange: (icono: string) => void;
  /** Alto máximo del panel con scroll (px). */
  altoMaximo?: number;
}

/**
 * Selector de íconos agrupados por rubro, con filtro por grupo y un campo
 * para pegar cualquier emoji que no esté en la lista.
 */
export default function SelectorIconos({ valor, onChange, altoMaximo = 220 }: Props) {
  const [grupoActivo, setGrupoActivo] = useState<string>("Todos");
  const [personalizado, setPersonalizado] = useState("");

  const grupos =
    grupoActivo === "Todos" ? GRUPOS_ICONOS : GRUPOS_ICONOS.filter((g) => g.nombre === grupoActivo);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1">
        {["Todos", ...GRUPOS_ICONOS.map((g) => g.nombre)].map((nombre) => (
          <button
            key={nombre}
            type="button"
            onClick={() => setGrupoActivo(nombre)}
            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
              grupoActivo === nombre
                ? "bg-[#1B87C8] text-white border-[#1B87C8]"
                : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
            }`}
          >
            {nombre}
          </button>
        ))}
      </div>

      <div
        className="overflow-y-auto rounded-lg border border-gray-200 bg-white p-2 flex flex-col gap-2"
        style={{ maxHeight: altoMaximo }}
      >
        {grupos.map((g) => (
          <div key={g.nombre}>
            {grupoActivo === "Todos" && (
              <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                {g.nombre}
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              {g.iconos.map((ic) => (
                <button
                  key={`${g.nombre}-${ic}`}
                  type="button"
                  title={ic}
                  onClick={() => onChange(ic)}
                  className={`w-8 h-8 rounded-lg text-base flex items-center justify-center transition-all cursor-pointer ${
                    valor === ic
                      ? "bg-[#F0F7FD] border-2 border-[#1B87C8] scale-105"
                      : "bg-white border border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  {ic}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <span className="text-xs text-gray-500 whitespace-nowrap">¿Otro? Pegá un emoji:</span>
        <input
          type="text"
          value={personalizado}
          onChange={(e) => {
            setPersonalizado(e.target.value);
            const ic = normalizarIcono(e.target.value);
            if (ic) onChange(ic);
          }}
          placeholder="🧯"
          maxLength={16}
          className="w-16 px-2 py-1 text-base text-center rounded-lg border border-gray-300 bg-white outline-none focus:border-[#1B87C8]"
        />
        <span className="text-xs text-gray-500">
          Seleccionado: <span className="text-lg align-middle">{valor}</span>
        </span>
      </div>
    </div>
  );
}
