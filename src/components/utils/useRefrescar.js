import { useEffect, useRef } from "react";

// Cada pantalla registra aquí cómo recargar SUS datos. Al deslizar hacia abajo (o con el botón en computadora)
// solo se recarga la pantalla visible, no todo el sistema.
export const EVENTO_REFRESCAR = "lpm-refrescar";

export const useRefrescar = (recargar) => {
  const ref = useRef(recargar);
  ref.current = recargar;
  useEffect(() => {
    const alRefrescar = (e) => {
      const p = ref.current?.();
      if (p && e.detail?.promesas) e.detail.promesas.push(Promise.resolve(p).catch(() => {}));
    };
    window.addEventListener(EVENTO_REFRESCAR, alRefrescar);
    return () => window.removeEventListener(EVENTO_REFRESCAR, alRefrescar);
  }, []);
};

export const refrescarPantalla = async () => {
  const detail = { promesas: [] };
  window.dispatchEvent(new CustomEvent(EVENTO_REFRESCAR, { detail }));
  await Promise.all([...detail.promesas, new Promise(r => setTimeout(r, 700))]);
};
