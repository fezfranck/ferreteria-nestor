"use client";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Categoria, obtenerCategorias } from "../lib/categorias";
import { suscribirTablaRealtime } from "../lib/realtimeManager";

interface CategoriasContextType {
  categorias: Categoria[];
  loading: boolean;
  error: string | null;
  refreshCategorias: () => Promise<void>;
}

const CategoriasContext = createContext<CategoriasContextType | null>(null);

export function CategoriasProvider({ children }: { children: React.ReactNode }) {
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchCategorias = useCallback(async () => {
    try {
      const data = await obtenerCategorias();
      setCategorias(data);
      setError(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "No se pudieron cargar las categorías";
      console.error("Error cargando categorías:", err);
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchCategorias();
    }, 0);
    const unsubscribe = suscribirTablaRealtime("categorias", () => {
      void fetchCategorias();
    });
    return () => {
      clearTimeout(t);
      unsubscribe();
    };
  }, [fetchCategorias]);

  return (
    <CategoriasContext.Provider
      value={{ categorias, loading, error, refreshCategorias: fetchCategorias }}
    >
      {children}
    </CategoriasContext.Provider>
  );
}

export function useCategorias() {
  const ctx = useContext(CategoriasContext);
  if (!ctx) {
    throw new Error("useCategorias debe usarse dentro de un CategoriasProvider");
  }
  return ctx;
}
