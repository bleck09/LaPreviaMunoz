import { useState, useEffect, useCallback } from "react";
import { db } from "../../firebase";
import { collection, getDocs, addDoc, deleteDoc, doc, query, where, writeBatch } from "firebase/firestore";

// Categorías ("familias") que crea la dueña: guardadas en la colección `categorias`.
// Si la regla de Firestore aún no existe, se usan las básicas y se avisa al intentar crear.
export const CATEGORIAS_BASE = ["Licores", "Vinos", "Cervezas", "Singani", "Whisky", "Ron", "Vodka", "Snacks", "Otros"];

// Se lee una sola vez por sesión: abrir el formulario no vuelve a pedir todas las categorías
let CACHE = null;

export const useCategorias = () => {
  const [categorias, setCategorias] = useState([]); // [{id, nombre}]
  const [sinPermiso, setSinPermiso] = useState(false);
  const [cargando, setCargando] = useState(true);

  const cargar = useCallback(async () => {
    if (CACHE) { setCategorias(CACHE); setCargando(false); return; }
    setCargando(true);
    try {
      const snap = await getDocs(collection(db, "categorias"));
      let lista = snap.docs.map(d => ({ id: d.id, nombre: d.data().nombre }));
      if (lista.length === 0) {
        // Primera vez: se siembran las básicas para que la dueña las edite o borre
        const creadas = [];
        for (const nombre of CATEGORIAS_BASE) {
          const ref = await addDoc(collection(db, "categorias"), { nombre });
          creadas.push({ id: ref.id, nombre });
        }
        lista = creadas;
      }
      lista.sort((a, b) => a.nombre.localeCompare(b.nombre));
      setCategorias(lista);
      setSinPermiso(false);
    } catch {
      setSinPermiso(true);
      setCategorias(CATEGORIAS_BASE.map(n => ({ id: `base-${n}`, nombre: n })));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => { if (!sinPermiso && categorias.length) CACHE = categorias; }, [categorias, sinPermiso]);

  const crear = async (nombre) => {
    const limpio = nombre.trim();
    if (!limpio) throw new Error("Escribe un nombre.");
    if (categorias.some(c => c.nombre.toLowerCase() === limpio.toLowerCase())) throw new Error("Esa categoría ya existe.");
    if (sinPermiso) throw new Error("Falta activar la regla de «categorias» en Firestore.");
    const ref = await addDoc(collection(db, "categorias"), { nombre: limpio });
    setCategorias(prev => [...prev, { id: ref.id, nombre: limpio }].sort((a, b) => a.nombre.localeCompare(b.nombre)));
    return limpio;
  };

  // Al renombrar, también se actualizan los productos que la usaban
  const renombrar = async (cat, nuevo) => {
    const limpio = nuevo.trim();
    if (!limpio || limpio === cat.nombre) return;
    if (categorias.some(c => c.id !== cat.id && c.nombre.toLowerCase() === limpio.toLowerCase())) throw new Error("Ya existe una categoría con ese nombre.");
    if (sinPermiso) throw new Error("Falta activar la regla de «categorias» en Firestore.");
    const usados = await getDocs(query(collection(db, "inventario"), where("categoria", "==", cat.nombre)));
    const lote = writeBatch(db);
    lote.update(doc(db, "categorias", cat.id), { nombre: limpio });
    usados.forEach(d => lote.update(d.ref, { categoria: limpio }));
    await lote.commit();
    setCategorias(prev => prev.map(c => (c.id === cat.id ? { ...c, nombre: limpio } : c)).sort((a, b) => a.nombre.localeCompare(b.nombre)));
  };

  // No se borra una categoría que todavía tiene productos
  const eliminar = async (cat) => {
    if (sinPermiso) throw new Error("Falta activar la regla de «categorias» en Firestore.");
    const usados = await getDocs(query(collection(db, "inventario"), where("categoria", "==", cat.nombre)));
    if (!usados.empty) throw new Error(`Tiene ${usados.size} producto(s). Cámbialos de categoría primero.`);
    await deleteDoc(doc(db, "categorias", cat.id));
    setCategorias(prev => prev.filter(c => c.id !== cat.id));
  };

  return { categorias, cargando, sinPermiso, crear, renombrar, eliminar };
};
