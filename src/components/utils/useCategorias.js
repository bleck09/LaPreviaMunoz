import { useState, useEffect, useCallback } from "react";
import { db } from "../../firebase";
import { collection, getDocs, addDoc, deleteDoc, doc, query, where, writeBatch } from "firebase/firestore";

// Categorías que crea la dueña (Whisky, Gaseosas, Dulces…): colección `categorias` con { nombre, tipo }.
// El tipo (licor, cerveza…) hace que cada formulario muestre solo las que le corresponden.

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
      const lista = snap.docs.map(d => ({ id: d.id, nombre: d.data().nombre, tipo: d.data().tipo || "" }));
      lista.sort((a, b) => a.nombre.localeCompare(b.nombre));
      setCategorias(lista);
      setSinPermiso(false);
    } catch {
      setSinPermiso(true);
      setCategorias([]);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => { if (!sinPermiso && categorias.length) CACHE = categorias; }, [categorias, sinPermiso]);

  const crear = async (nombre, tipo = "") => {
    const limpio = nombre.trim();
    if (!limpio) throw new Error("Escribe un nombre.");
    if (categorias.some(c => c.nombre.toLowerCase() === limpio.toLowerCase())) throw new Error("Esa categoría ya existe.");
    if (sinPermiso) throw new Error("Falta activar la regla de «categorias» en Firestore.");
    const ref = await addDoc(collection(db, "categorias"), { nombre: limpio, tipo });
    setCategorias(prev => [...prev, { id: ref.id, nombre: limpio, tipo }].sort((a, b) => a.nombre.localeCompare(b.nombre)));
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
