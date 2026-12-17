import PantallaCarga from "../../utils/PantallaCarga";
import PropTypes from "prop-types";
import { confirmar } from "../../utils/Confirmar";
import { useRefrescar } from "../../utils/useRefrescar";
import { checksumOk } from "../../utils/codigos";
import React, { useState, useEffect, useRef, useCallback } from "react";
import { db } from "../../../firebase";
import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc, Timestamp, increment, deleteField } from "firebase/firestore";
import toast from "react-hot-toast";
import { FiCamera, FiPlus, FiEdit2, FiTrash2, FiSearch, FiImage, FiUploadCloud, FiCheck, FiChevronLeft, FiChevronRight, FiX, FiTag, FiPackage, FiCopy, FiHelpCircle, FiMoreVertical, FiMaximize2, FiSave } from "react-icons/fi";
import { MdQrCodeScanner } from "react-icons/md";
import { LuScanBarcode, LuWine } from "react-icons/lu";
import EscanerCodigo from "../../utils/EscanerCodigo";
import { comprimirImagen } from "../../utils/imagenes";
import EditorFoto from "../../utils/EditorFoto";
import { useCategorias } from "../../utils/useCategorias";
import { SelectorCategoria, GestorCategorias } from "../../utils/Categorias";
import GuiaFoto from "../../utils/GuiaFoto";
import { PasoPresentaciones, PasoCompra, PasoPrecios } from "../../utils/Presentaciones";
import { TIPOS, TAMANOS, presentacionesDe, factoresDe, armarNiveles, recalcularNiveles, descomponerStock, nombreUnidades, inferirTipo, claveFamilia, etiquetaVariante, coincideBusqueda, agruparProductos, llevaStock, generarCodigoInterno } from "../../utils/productos";
import "./Inventario.css";

const FORM_VACIO = {
  sinCodigo: false, // producto sin código de barras: se le crea uno interno
  tipo: "", // licor | cerveza | sinalcohol | cigarro | snack | otro (se elige al empezar)
  tamano: "", // Pequeña | Mediana | Grande (opcional)
  controlaStock: true,
  niveles: [], // presentaciones: Unidad, Cajetilla, Cartón, Caja… cada una con trae, cant, costo, precio, codigo
  nombre: "",
  marca: "",
  categoria: "",
  contenido: "", // número: 750, 1, 355...
  unidadMedida: "ml", // ml, L, cl, g, kg
  envase: "Botella", // uno de la lista del tipo, o "Otro" + texto libre
  envaseOtro: "", // nombre del envase cuando eliges "Otro"
  codigoBarras: "", // código de la unidad base (los de las presentaciones mayores van en niveles)
  costoUnitario: "0.00", // costo promedio por unidad base (se calcula)
  margen: "20", // 20% por defecto
  stockMinimo: "5", // Aviso de stock bajo (en la presentación de avisoEn)
  avisoEn: "", // vacío = unidad base
  fotoUrl: ""
};

const UNIDADES_VOLUMEN = ["ml", "cl", "L"];
const UNIDADES_PESO = ["g", "kg", "ml", "L"];

// Separa "750 ml" / "1L" / "lata 355ml" en número y unidad para editar productos antiguos
const parsearContenido = (texto = "") => {
  const m = String(texto).match(/(\d+(?:[.,]\d+)?)\s*(ml|cl|l|g|kg)\b/i);
  if (!m) return { contenido: "", unidadMedida: "ml" };
  const u = m[2].toLowerCase();
  return { contenido: m[1].replace(",", "."), unidadMedida: u === "l" ? "L" : u };
};

// modoCompra: se usa desde Compras solo para registrar un producto nuevo con el mismo formulario de siempre.
// Botón «?» que abre una explicación corta debajo del campo
const AyudaCampo = ({ texto }) => {
  const [abierta, setAbierta] = useState(false);
  if (!texto) return null;
  return (
    <>
      <button type="button" className="campo-ayuda" onClick={() => setAbierta(!abierta)} aria-label="Ayuda" aria-expanded={abierta}>?</button>
      {abierta && <span className="campo-ayuda-txt">{texto[0]}<em>{texto[1]}</em></span>}
    </>
  );
};
AyudaCampo.propTypes = { texto: PropTypes.arrayOf(PropTypes.string) };

const Inventario = ({ modoCompra = null }) => {
  const { categorias, sinPermiso, crear: crearCategoria, renombrar, eliminar } = useCategorias();
  const [verCategorias, setVerCategorias] = useState(false);
  const [reponiendo, setReponiendo] = useState(null); // producto al que se le suma stock
  const [rep, setRep] = useState({ cant: {}, costo: {} }); // lo que llegó al reponer, por presentación
  const [productos, setProductos] = useState([]);
  const [busqueda, setBusqueda] = useState("");
  const [filtroStock, setFiltroStock] = useState("todos"); // todos | bajo | agotado
  const [fotoGrande, setFotoGrande] = useState(null);
  const [menuProd, setMenuProd] = useState(null); // producto con el menú de acciones abierto
  const [cargando, setCargando] = useState(true);

  // Modal, escáner y formulario
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [fotoArchivo, setFotoArchivo] = useState(null);
  const [fotoPreview, setFotoPreview] = useState(null);
  const [fotoFinal, setFotoFinal] = useState(null);  // foto ya editada (data URL) lista para guardar
  const [editorArchivo, setEditorArchivo] = useState(null); // foto que se está encuadrando y recortando
  const cerrarEditor = useCallback(() => setEditorArchivo(null), []);
  const [paso, setPaso] = useState(1);
  const cuerpoPaso = useRef(null);
  const inputCamara = useRef(null);
  const inputGaleria = useRef(null);
  const [consejoFoto, setConsejoFoto] = useState(false); // guía animada antes de tomar la foto
  const tomarFoto = () => {
    if (localStorage.getItem("lpm_guia_foto") === "1") inputCamara.current?.click();
    else setConsejoFoto(true);
  };
  const [escaner, setEscaner] = useState(null); // null | "nuevo" | "buscar" | "unidad" | "caja"
  const [form, setForm] = useState(FORM_VACIO);

  const obtenerInventario = async () => {
    try {
      setCargando(true);
      const querySnapshot = await getDocs(collection(db, "inventario"));
      const lista = querySnapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      lista.sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""));
      setProductos(lista);
    } catch {
      toast.error("Error al cargar inventario.");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    obtenerInventario();
    if (modoCompra) abrirNuevo(modoCompra.codigoInicial || "");
  }, []);
  useRefrescar(obtenerInventario);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setEditorArchivo(file); // se abre el editor: encuadre y fondo
    }
    e.target.value = ""; // permite volver a elegir la misma foto
  };

  // El editor devuelve la foto lista (WebP con transparencia o JPEG)
  const fotoLista = (dataUrl) => {
    setFotoArchivo(editorArchivo);
    setFotoFinal(dataUrl);
    setFotoPreview(dataUrl);
    setEditorArchivo(null);
  };

  // ==========================================
  // CÓDIGOS DE BARRAS
  // ==========================================
  const buscarPorCodigo = (codigo) =>
    productos.find(p => presentacionesDe(p).some(x => x.codigo === codigo));

  const PASOS = ["Producto", "Detalles", "Presentación", "Compra", "Precios"];
  // Valida los campos obligatorios del paso actual antes de avanzar
  const pasoValido = () => {
    const campos = cuerpoPaso.current?.querySelectorAll("input, select") || [];
    for (const c of campos) if (!c.checkValidity()) { c.reportValidity(); return false; }
    if (paso === 2 && !form.categoria) { toast.error("Elige una categoría o crea una nueva."); return false; }
    return true;
  };
  const siguiente = () => { if (pasoValido()) setPaso(p => Math.min(PASOS.length, p + 1)); };
  // Guardar solo lo básico (sin compra ni precios) para completar después
  const guardarRapido = () => {
    if (!pasoValido()) return;
    if (!form.nombre.trim()) { toast.error("Escribe el nombre del producto."); setPaso(2); return; }
    if (!form.categoria) { toast.error("Elige una categoría o crea una nueva."); setPaso(2); return; }
    handleSubmit({ preventDefault() {} }, true);
  };
  const irAPaso = (n) => { if (n <= paso || pasoValido()) setPaso(n); };
  // Enter avanza de paso (y no guarda por error) hasta llegar al último
  const teclaFormulario = (e) => {
    if (e.key === "Enter" && e.target.tagName === "INPUT" && paso < PASOS.length) { e.preventDefault(); siguiente(); }
  };

  const abrirNuevo = (codigoBarras = "") => {
    setPaso(1);
    setEditandoId(null);
    setForm({ ...FORM_VACIO, codigoBarras });
    setFotoArchivo(null);
    setFotoFinal(null);
    setFotoPreview(null);
    setModalAbierto(true);
  };

  // Al elegir el tipo se cargan sus valores por defecto (envase, paquete, categoría…)
  const elegirTipo = (t) => {
    const c = TIPOS[t];
    setForm(prev => recalcularNiveles({
      ...prev,
      tipo: t,
      unidadMedida: c.unidad || "ml",
      envase: c.envase,
      categoria: c.categoriaAuto || c.categoria || "", // cigarros y «otro» ya traen su categoría; el resto la elige
      controlaStock: !c.sinStockPorDefecto,
      niveles: armarNiveles(c.nivelesDefecto, [], c.comunes),
      tamano: ""
    }));
    setPaso(1);
  };

  // Otro tamaño del mismo producto (Fanta 500 ml → Fanta 2 L): copia lo común y deja vacío lo propio del tamaño
  const abrirOtroTamano = (p) => {
    setPaso(1);
    setEditandoId(null);
    setForm({
      ...FORM_VACIO,
      tipo: inferirTipo(p),
      nombre: p.nombre || "",
      marca: p.marca || "",
      categoria: p.categoria || "",
      unidadMedida: p.unidadMedida || "ml",
      ...(() => {
        const lista = TIPOS[inferirTipo(p)].envases;
        const e = p.envase || "";
        return !e || lista.includes(e) || !lista.length ? { envase: e, envaseOtro: "" } : { envase: "Otro", envaseOtro: e };
      })(),
      niveles: presentacionesDe(p).map((x, i, arr) => ({
        nombre: x.nombre, antes: i ? arr[i - 1].nombre : "", trae: i ? String(Math.round(x.factor / arr[i - 1].factor)) : "",
        cant: "", costo: "", precio: "", precioEditado: false, codigo: ""
      })),
      margen: String(p.margen ?? 20),
      controlaStock: llevaStock(p),
      stockMinimo: String(p.avisoCant ?? p.stockMinimo ?? 5),
      avisoEn: p.avisoEn || ""
    });
    setFotoArchivo(null);
    setFotoFinal(null);
    setFotoPreview(null);
    setModalAbierto(true);
    toast("Escanea o escribe el código y elige el nuevo tamaño", { icon: "📏" });
  };

  // Si vienes de Vender con un código sin registrar, se abre el formulario con ese código
  useEffect(() => {
    const codigo = sessionStorage.getItem("producto_nuevo");
    if (codigo) { sessionStorage.removeItem("producto_nuevo"); abrirNuevo(codigo); }
  }, []);

  const abrirEditar = (producto) => {
    setPaso(1);
    setEditandoId(producto.id);
    setForm({
      ...FORM_VACIO,
      tipo: inferirTipo(producto),
      sinCodigo: String(producto.codigoBarras || "").startsWith("LPM-"),
      tamano: producto.tamano || "",
      controlaStock: llevaStock(producto),
      nombre: producto.nombre || "",
      categoria: producto.categoria || "",
      marca: producto.marca || "",
      ...(producto.contenido ? { contenido: String(producto.contenido), unidadMedida: producto.unidadMedida || "ml" } : parsearContenido(producto.presentacion)),
      ...(() => {
        const lista = TIPOS[inferirTipo(producto)].envases;
        const e = producto.envase ?? "Botella";
        return !e || lista.includes(e) || !lista.length ? { envase: e, envaseOtro: "" } : { envase: "Otro", envaseOtro: e };
      })(),
      codigoBarras: presentacionesDe(producto)[0].codigo || "",
      costoUnitario: producto.costoUnitario ?? "0.00",
      margen: producto.margen ?? "20",
      ...(() => {
        const pres = presentacionesDe(producto);
        const cants = descomponerStock(producto.stockUnidades, pres.map(x => x.factor));
        return {
          niveles: pres.map((x, i) => ({
            nombre: x.nombre, antes: i ? pres[i - 1].nombre : "", trae: i ? String(Math.round(x.factor / pres[i - 1].factor)) : "",
            cant: String(cants[i]), costo: x.costo > 0 ? String(x.costo) : "", precio: x.precio > 0 ? String(x.precio) : "", noVende: !(x.precio > 0), precioEditado: true, codigo: x.codigo || ""
          }))
        };
      })(),
      stockMinimo: producto.avisoCant ?? producto.stockMinimo ?? "5",
      avisoEn: producto.avisoEn || "",
      fotoUrl: producto.fotoUrl || ""
    });
    setFotoArchivo(null);
    setFotoFinal(null);
    setFotoPreview(producto.fotoUrl || null);
    setModalAbierto(true);
  };

  const alEscanear = (codigo) => {
    const modo = escaner;
    if (!checksumOk(codigo) && !buscarPorCodigo(codigo)) {
      toast.error("No se leyó bien. Acerca y enfoca el código, e intenta otra vez.", { id: "lectura-mala" });
      setEscaner(null);
      setTimeout(() => setEscaner(modo), 80); // se vuelve a abrir la cámara para otro intento
      return;
    }
    setEscaner(null);
    if (modo === "nuevo") {
      const existente = buscarPorCodigo(codigo);
      if (existente) {
        toast.success(`Ya existe: ${existente.nombre}`);
        abrirEditar(existente);
      } else {
        abrirNuevo(codigo);
      }
    } else if (modo === "buscar") {
      const existente = buscarPorCodigo(codigo);
      if (existente) {
        toast.success(`Ya existe: ${existente.nombre}`);
        abrirEditar(existente);
      } else {
        toast("Producto nuevo: completa los datos", { icon: "🆕" });
        abrirNuevo(codigo);
      }
    } else if (modo === "unidad") {
      const existente = buscarPorCodigo(codigo);
      if (existente && existente.id !== editandoId) {
        toast.error(`Ese código ya es de «${existente.nombre}»`);
        cerrarModal();
        abrirEditar(existente);
        return;
      }
      setForm(prev => ({ ...prev, codigoBarras: codigo }));
    } else if (modo?.startsWith("nivel:")) {
      const i = Number(modo.split(":")[1]);
      const existente = buscarPorCodigo(codigo);
      if (existente && existente.id !== editandoId) { toast.error(`Ese código ya es de «${existente.nombre}»`); return; }
      setForm(prev => ({ ...prev, niveles: prev.niveles.map((n, j) => (j === i ? { ...n, codigo } : n)) }));
    }
  };

  // Un lector USB/Bluetooth escribe el código y pulsa Enter: en la búsqueda abre el producto,
  // y en el formulario evita que Enter guarde sin querer.
  const teclaBusqueda = (e) => {
    if (e.key !== "Enter") return;
    const codigo = busqueda.trim();
    if (!codigo) return;
    const existente = buscarPorCodigo(codigo);
    if (existente) {
      setBusqueda("");
      abrirEditar(existente);
    } else if (/^\d{6,}$/.test(codigo)) {
      setBusqueda("");
      abrirNuevo(codigo);
    }
  };
  const bloquearEnter = (e) => {
    if (e.key === "Enter") e.preventDefault();
  };

  // ==========================================
  // GUARDAR
  // ==========================================
  const handleSubmit = async (e, rapido = false) => {
    e.preventDefault();
    if (paso < PASOS.length && !rapido) { siguiente(); return; } // nunca guardar antes del último paso
    // Sin código de barras: se asigna un código interno para que el producto igual se pueda buscar y escanear
    const escrito = form.codigoBarras.trim();
    const codigoBarras = (form.sinCodigo && !editandoId)
      ? generarCodigoInterno(productos.map(p => p.codigoBarras))
      : escrito || generarCodigoInterno(productos.map(p => p.codigoBarras)); // sin código escrito: se crea uno interno y se puede cambiar al editar
    const codigosAltos = form.niveles.slice(1).map(n => n.codigo.trim());
    const todos = [codigoBarras, ...codigosAltos].filter(Boolean);

    if (new Set(todos).size !== todos.length) {
      toast.error("Cada presentación debe tener un código distinto.");
      return;
    }
    const repetido = productos.find(p =>
      p.id !== editandoId && presentacionesDe(p).some(x => x.codigo && todos.includes(x.codigo))
    );
    if (repetido) {
      toast.error(`Ese código ya está en "${repetido.nombre}".`);
      return;
    }
    if (!rapido && !form.niveles.some(n => parseFloat(n.precio) > 0)) {
      toast.error("Pon el precio de venta de al menos una presentación.");
      setPaso(5);
      return;
    }

    setGuardando(true);
    try {
      let imagen = form.fotoUrl;
      if (fotoArchivo) imagen = fotoFinal || await comprimirImagen(fotoArchivo);

      const conStock = form.controlaStock;
      const tieneMedida = TIPOS[form.tipo]?.medida !== "ninguna" && parseFloat(form.contenido) > 0;
      const fs = factoresDe(form.niveles);
      const presentaciones = form.niveles.map((n, i) => ({
        nombre: n.nombre, factor: fs[i], trae: i ? Math.max(1, parseInt(n.trae) || 1) : 0,
        costo: parseFloat(n.costo) || 0, precio: parseFloat(n.precio) || 0, codigo: i === 0 ? codigoBarras : n.codigo.trim()
      }));
      const alta = presentaciones[1]; // el primer nivel mayor sigue guardándose en los campos de siempre (Resumen y reportes)
      const stockFinal = !conStock ? 0 : Math.round(form.niveles.reduce((a, n, i) => a + (parseFloat(n.cant) || 0) * fs[i], 0));
      const datosProducto = {
        nombre: form.nombre.trim(),
        marca: form.marca.trim(),
        categoria: form.categoria.trim(),
        tipo: form.tipo,
        tamano: form.tamano,
        controlaStock: conStock,
        contenido: tieneMedida ? parseFloat(form.contenido) : 0,
        unidadMedida: tieneMedida ? form.unidadMedida : "",
        envase: form.envase === "Otro" ? (form.envaseOtro.trim() || "Otro") : form.envase,
        presentacion: tieneMedida ? `${parseFloat(form.contenido)} ${form.unidadMedida}` : "",
        presentaciones,
        codigoBarras,
        codigoCaja: alta?.codigo || "",
        tipoPaquete: alta?.nombre || "",
        costoPaquete: alta?.costo || 0,
        unidadesPaquete: alta?.factor || 1,
        costoUnitario: parseFloat(form.costoUnitario) || 0,
        margen: parseFloat(form.margen) || 0,
        precioVenta: presentaciones[0].precio,
        precioCaja: alta?.precio || 0,
        stockUnidades: stockFinal,
        stockMinimo: Math.round((parseFloat(form.stockMinimo) || 0) * (fs[Math.max(0, form.niveles.findIndex(n => n.nombre === form.avisoEn))])),
        avisoEn: form.niveles.some(n => n.nombre === form.avisoEn) ? form.avisoEn : form.niveles[0].nombre,
        avisoCant: parseFloat(form.stockMinimo) || 0,
        fotoUrl: imagen,
        actualizado: Timestamp.now()
      };

      if (editandoId) {
        const previo = productos.find(x => x.id === editandoId);
        const precioCambio = JSON.stringify(presentacionesDe(previo || {}).map(x => Number(x.precio) || 0)) !== JSON.stringify(presentacionesDe(datosProducto).map(x => Number(x.precio) || 0));
        await updateDoc(doc(db, "inventario", editandoId), previo?.costoSubio && precioCambio ? { ...datosProducto, costoSubio: deleteField() } : datosProducto);
        toast.success("Producto actualizado 📦");
      } else {
        const ref = await addDoc(collection(db, "inventario"), { ...datosProducto, creado: Timestamp.now() });
        toast.success("Producto registrado 🚀");
        if (modoCompra) modoCompra.onCreado({ id: ref.id, ...datosProducto }, form.niveles.map((n, i) => ({ nombre: n.nombre, cant: parseFloat(n.cant) || 0, costo: parseFloat(n.costo) || 0, factor: fs[i] })));
      }

      cerrarModal();
      obtenerInventario();
    } catch (error) {
      toast.error("Error al guardar el producto.");
      console.error(error);
    } finally {
      setGuardando(false);
    }
  };

  const abrirReponer = (p) => { setReponiendo(p); setRep({ cant: {}, costo: {} }); };
  const confirmarReponer = async () => {
    const pres = presentacionesDe(reponiendo);
    const unidades = Math.round(pres.reduce((a, x, i) => a + (parseFloat(rep.cant[i]) || 0) * x.factor, 0));
    if (!(unidades > 0)) { toast.error("Escribe cuánto llegó."); return; }
    const cambios = { stockUnidades: increment(unidades), actualizado: Timestamp.now() };
    // Si pones lo que pagaste, el costo por unidad pasa a ser el promedio entre lo que había y lo que llegó
    const costoViejo = Number(reponiendo.costoUnitario) || 0;
    let gasto = 0, hayCosto = false;
    pres.forEach((x, i) => {
      const q = parseFloat(rep.cant[i]) || 0, c = parseFloat(rep.costo[i]);
      if (q > 0) { if (!isNaN(c) && c > 0) { gasto += q * c; hayCosto = true; } else gasto += q * x.factor * costoViejo; }
    });
    if (hayCosto) {
      const hay = Math.max(0, Number(reponiendo.stockUnidades) || 0);
      cambios.costoUnitario = Number((((hay * costoViejo) + gasto) / (hay + unidades)).toFixed(2));
      cambios.presentaciones = pres.map((x, i) => { const c = parseFloat(rep.costo[i]); return !isNaN(c) && c > 0 ? { ...x, costo: c } : x; });
      if (pres[1] && parseFloat(rep.costo[1]) > 0) cambios.costoPaquete = parseFloat(rep.costo[1]);
    }
    try {
      await updateDoc(doc(db, "inventario", reponiendo.id), cambios);
      toast.success(`+${unidades} ${nombreUnidades(pres[0].nombre)} de ${reponiendo.nombre}`);
      setReponiendo(null);
      obtenerInventario();
    } catch {
      toast.error("No se pudo actualizar el stock.");
    }
  };

  const eliminarProducto = async (id) => {
    if (await confirmar({ titulo: "¿Eliminar este producto?", mensaje: "Se borrará del inventario para siempre. Esto no se puede deshacer.", textoOk: "Sí, eliminar", peligro: true })) {
      try {
        await deleteDoc(doc(db, "inventario", id));
        toast.success("Producto eliminado");
        obtenerInventario();
      } catch {
        toast.error("Error al eliminar.");
      }
    }
  };

  const cerrarModal = () => {
    setModalAbierto(false);
    setEditandoId(null);
    setFotoArchivo(null);
    setFotoPreview(null);
    setForm(FORM_VACIO);
    if (modoCompra) modoCompra.onCerrar();
  };

  const estadoStock = (p) => {
    if (!llevaStock(p)) return "libre";
    const n = Number(p.stockUnidades);
    if (n <= 0) return "agotado";
    return n <= Number(p.stockMinimo ?? 5) ? "bajo" : "ok";
  };
  const sinPrecio = (p) => !presentacionesDe(p).some(x => Number(x.precio) > 0);
  const cuentaPendiente = productos.filter(sinPrecio).length;
  const cuentaSube = productos.filter(p => p.costoSubio).length;
  const cuentaBajo = productos.filter(p => estadoStock(p) === "bajo").length;
  const cuentaAgotado = productos.filter(p => estadoStock(p) === "agotado").length;
  const productosFiltrados = productos.filter(p => coincideBusqueda(p, busqueda) && (filtroStock === "todos" || (filtroStock === "pendiente" ? sinPrecio(p) : filtroStock === "sube" ? Boolean(p.costoSubio) : estadoStock(p) === filtroStock)));
  const grupos = agruparProductos(productosFiltrados);
  const cfg = TIPOS[form.tipo] || TIPOS.otro;
  // Otros tamaños ya registrados con el mismo nombre (para avisar y no duplicar)
  const hermanos = form.nombre.trim()
    ? productos.filter(p => p.id !== editandoId && claveFamilia(p) === claveFamilia({ nombre: form.nombre, marca: form.marca }))
    : [];

  const tarjeta = (p, enGrupo) => {
    const est = estadoStock(p);
    const precios = presentacionesDe(p).filter(x => Number(x.precio) > 0);
    const principal = precios[0];
    return (
      <div key={p.id} className={`pc-card pc-${est}`} onClick={() => setMenuProd(p)} role="button" tabIndex={0} aria-label={`Opciones de ${p.nombre}`}
        onKeyDown={(e) => { if (e.key === "Enter") setMenuProd(p); }}>
        <div className="pc-cab">
          <strong className="pc-nombre">{enGrupo ? etiquetaVariante(p) : `${p.marca ? `${p.marca} ` : ""}${p.nombre}`}</strong>
          <FiMoreVertical className="pc-mas" />
        </div>
        <div className="pc-foto">
          {p.fotoUrl ? <img src={p.fotoUrl} alt="" /> : <FiImage />}
          <span className={`pc-stock pc-stock--${est}`}>{est === "libre" ? "Sin límite" : est === "agotado" ? "Agotado" : `Stock ${p.stockUnidades}`}</span>
          {p.fotoUrl && (
            <button type="button" className="pc-lupa" aria-label="Ver foto grande"
              onClick={(e) => { e.stopPropagation(); setFotoGrande({ foto: p.fotoUrl, nombre: [p.marca, p.nombre].filter(Boolean).join(" "), detalle: [p.tamano, p.presentacion].filter(Boolean).join(" · ") }); }}><FiMaximize2 /></button>
          )}
        </div>
        {p.costoSubio && <span className="pc-sube">▲ Costo subió · revisar precio</span>}
        <span className="pc-precio">{principal ? `${principal.nombre !== "Unidad" ? `${principal.nombre} ` : ""}Bs ${Number(principal.precio).toFixed(2)}` : "Falta precio"}</span>
      </div>
    );
  };

  return (
    <div className={`inventario-container ${modoCompra ? "inv-solomodal" : ""}`}>
      {!modoCompra && (
      <>
      <div className="inventario-header">
        <div>
          <h2>Productos y <span>Stock</span></h2>
          <p>{productos.length} productos registrados</p>
        </div>
        <div className="inv-acciones">
          <button className="btn btn--fantasma btn--icono" onClick={() => setVerCategorias(true)} aria-label="Categorías" title="Categorías"><FiTag /></button>
        </div>
        <div className="inv-acciones solo-pc">
          <button className="btn-outline-glass" onClick={() => setEscaner("buscar")}>
            <MdQrCodeScanner size={20} /> Escanear
          </button>
          <button className="btn-cyan-glow" onClick={() => abrirNuevo()}>
            <FiPlus size={18} /> Nuevo
          </button>
        </div>
      </div>

      <div className="inv-hero">
        <LuWine className="inv-hero-ico" aria-hidden="true" />
        <div className="inv-hero-txt">
          <b>{productos.length}</b>
          <span>{productos.length === 1 ? "Producto" : "Productos"}</span>
        </div>
              <div className="buscador buscador--accion inv-buscador-hero">
          <FiSearch className="search-icon" />
          <input
            type="text"
            placeholder="Buscar producto o código"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            onKeyDown={teclaBusqueda}
          />
          <button type="button" className="btn btn--activo btn--icono btn--chico buscador-accion solo-movil" onClick={() => setEscaner("buscar")} aria-label="Escanear para buscar">
            <MdQrCodeScanner size={20} />
          </button>
        </div>
      </div>

      <div className="inv-tabs" role="tablist">
        <div className="inv-tabs-lista">
          {[
            ["todos", "Todos", productos.length],
            ...(cuentaPendiente > 0 ? [["pendiente", "Por completar", cuentaPendiente]] : []),
            ...(cuentaSube > 0 ? [["sube", "Revisar precio", cuentaSube]] : []),
            ["bajo", "Stock bajo", cuentaBajo],
            ["agotado", "Agotados", cuentaAgotado]
          ].map(([id, nombre, n]) => (
            <button type="button" key={id} role="tab" aria-selected={filtroStock === id} className={`inv-tab ${filtroStock === id ? "activa" : ""} inv-tab--${id}`} onClick={() => setFiltroStock(id)}>
              {nombre} <i>{n}</i>
            </button>
          ))}
        </div>
        <button type="button" className="inv-tab-cat" onClick={() => setVerCategorias(true)} aria-label="Categorías"><FiTag /></button>
      </div>

      <div className="buscador buscador--accion mb-4 inv-buscador-pc">
        <FiSearch className="search-icon" />
        <input
          type="text"
          placeholder="Buscar producto o código"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          onKeyDown={teclaBusqueda}
        />
        <button type="button" className="btn btn--activo btn--icono btn--chico buscador-accion solo-movil" onClick={() => setEscaner("buscar")} aria-label="Escanear para buscar">
          <MdQrCodeScanner size={20} />
        </button>
      </div>

      <div className="cat-chips filtros-stock inv-chips-pc">
        <button type="button" className={`chip ${filtroStock === "todos" ? "chip--activo" : ""}`} onClick={() => setFiltroStock("todos")}>Todos ({productos.length})</button>
        {cuentaPendiente > 0 && <button type="button" className={`chip chip-aviso ${filtroStock === "pendiente" ? "chip--activo" : ""}`} onClick={() => setFiltroStock("pendiente")}>Por completar ({cuentaPendiente})</button>}
        {cuentaSube > 0 && <button type="button" className={`chip chip-aviso ${filtroStock === "sube" ? "chip--activo" : ""}`} onClick={() => setFiltroStock("sube")}>Revisar precio ({cuentaSube})</button>}
        <button type="button" className={`chip chip-aviso ${filtroStock === "bajo" ? "chip--activo" : ""}`} onClick={() => setFiltroStock("bajo")}>Stock bajo ({cuentaBajo})</button>
        <button type="button" className={`chip chip-peligro ${filtroStock === "agotado" ? "chip--activo" : ""}`} onClick={() => setFiltroStock("agotado")}>Agotados ({cuentaAgotado})</button>
        <button type="button" className="chip chip-icono solo-movil" onClick={() => setVerCategorias(true)} aria-label="Categorías"><FiTag /></button>
      </div>

      {!cargando && (
        <h4 className="inv-seccion">
          {{ todos: "Mis productos", pendiente: "Por completar", sube: "Revisar precio", bajo: "Stock bajo", agotado: "Agotados" }[filtroStock]} ({productosFiltrados.length})
        </h4>
      )}

      <div className="prod-grid">
        {cargando ? (
          <div className="prod-vacio"><PantallaCarga enLinea /></div>
        ) : productosFiltrados.length === 0 ? (
          <p className="prod-vacio">No hay productos.</p>
        ) : (
          grupos.map((g) => g.items.length === 1 ? tarjeta(g.items[0], false) : (
            <div key={g.clave} className="prod-grupo">
              <div className="prod-grupo-cab">
                <strong>{g.marca ? `${g.marca} · ` : ""}{g.nombre}</strong>
                <span>{g.items.length} tamaños</span>
              </div>
              <div className="prod-grupo-lista">{g.items.map(p => tarjeta(p, true))}</div>
            </div>
          ))
        )}
      </div>

      <button type="button" className="fab solo-movil" onClick={() => abrirNuevo()} aria-label="Nuevo producto"><FiPlus size={28} /></button>
      </>
      )}

      {escaner && <EscanerCodigo
          onDetect={alEscanear}
          onClose={() => setEscaner(null)}
          mensaje={escaner === "nuevo" ? "Escanea el código del producto nuevo" : ""}
        />}

      {fotoGrande && (
        <div className="foto-grande-fondo" onClick={() => setFotoGrande(null)} role="dialog" aria-label="Foto del producto">
          <button type="button" className="btn btn--fantasma btn--icono foto-grande-cerrar" onClick={() => setFotoGrande(null)} aria-label="Cerrar"><FiX /></button>
          <img src={fotoGrande.foto} alt={fotoGrande.nombre} onClick={(e) => e.stopPropagation()} />
          <div className="foto-grande-pie"><b>{fotoGrande.nombre}</b>{fotoGrande.detalle && <small>{fotoGrande.detalle}</small>}</div>
        </div>
      )}

      {menuProd && (
        <div className="cat-fondo" onClick={() => setMenuProd(null)}>
          <div className="cat-hoja" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Acciones del producto">
            <div className="acc-cab">
              <span className="acc-foto">{menuProd.fotoUrl ? <img src={menuProd.fotoUrl} alt="" /> : <FiImage />}</span>
              <div>
                <strong>{[menuProd.marca, menuProd.nombre].filter(Boolean).join(" ")}</strong>
                <small>{[menuProd.categoria, [menuProd.tamano, menuProd.presentacion].filter(Boolean).join(" ")].filter(Boolean).join(" · ")}</small>
                <small>{llevaStock(menuProd) ? `Stock: ${menuProd.stockUnidades} unidades` : "Sin control de stock"}{menuProd.codigoBarras ? ` · ${menuProd.codigoBarras}` : ""}</small>
              </div>
            </div>
            {menuProd.costoSubio && (
              <div className="acc-sube">
                <b>▲ El costo subió de Bs {Number(menuProd.costoSubio.antes).toFixed(2)} a Bs {Number(menuProd.costoSubio.ahora).toFixed(2)}</b>
                <small>por {String(menuProd.costoSubio.presentacion || "unidad").toLowerCase()}. Revisa si debes actualizar el precio de venta.</small>
                <div>
                  <button type="button" onClick={() => { const p = menuProd; setMenuProd(null); abrirEditar(p); setPaso(5); }}>Actualizar precio de venta</button>
                  <button type="button" className="sec" onClick={async () => { const id = menuProd.id; setMenuProd(null); try { await updateDoc(doc(db, "inventario", id), { costoSubio: deleteField() }); setProductos(ps => ps.map(x => (x.id === id ? { ...x, costoSubio: null } : x))); } catch { toast.error("No se pudo guardar."); } }}>Ya lo revisé</button>
                </div>
              </div>
            )}
            <div className="acc-precios">
              {presentacionesDe(menuProd).filter(x => Number(x.precio) > 0).map(x => <span key={x.nombre}>{x.nombre} <b>Bs {Number(x.precio).toFixed(2)}</b></span>)}
            </div>
            <div className="acc-lista">
              {llevaStock(menuProd) && <button type="button" onClick={() => { const p = menuProd; setMenuProd(null); abrirReponer(p); }}><FiPackage /> Reponer stock</button>}
              <button type="button" onClick={() => { const p = menuProd; setMenuProd(null); abrirEditar(p); }}><FiEdit2 /> Editar producto</button>
              <button type="button" onClick={() => { const p = menuProd; setMenuProd(null); abrirOtroTamano(p); }}><FiCopy /> Crear otro tamaño</button>
              <button type="button" className="acc-peligro" onClick={() => { const id = menuProd.id; setMenuProd(null); eliminarProducto(id); }}><FiTrash2 /> Eliminar</button>
            </div>
          </div>
        </div>
      )}

      {editorArchivo && <EditorFoto archivo={editorArchivo} onListo={fotoLista} onCancelar={cerrarEditor} />}

      {consejoFoto && (
        <GuiaFoto onDone={(noMas) => {
          if (noMas) localStorage.setItem("lpm_guia_foto", "1");
          setConsejoFoto(false);
          inputCamara.current?.click();
        }} />
      )}

      {verCategorias && (
        <GestorCategorias categorias={categorias} sinPermiso={sinPermiso} crear={crearCategoria} renombrar={renombrar} eliminar={eliminar} onClose={() => setVerCategorias(false)} />
      )}

      {reponiendo && (
        <div className="cat-fondo" onClick={() => setReponiendo(null)}>
          <div className="cat-hoja" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Reponer stock">
            <div className="modal-titulo">
              <h3>Reponer stock</h3>
              <button type="button" className="btn btn--fantasma btn--icono btn--chico" onClick={() => setReponiendo(null)} aria-label="Cerrar"><FiX /></button>
            </div>
            <p className="texto-tenue">{reponiendo.nombre} · hay {reponiendo.stockUnidades} unidades</p>
            {(() => {
              const pres = presentacionesDe(reponiendo);
              const total = Math.round(pres.reduce((a, x, i) => a + (parseFloat(rep.cant[i]) || 0) * x.factor, 0));
              return (
                <div className="reponer-campos">
                  <h4>¿Qué llegó? <small>y a cuánto lo compraste (opcional)</small></h4>
                  {pres.map((x, i) => (
                    <div className="form-row" key={x.nombre}>
                      <div className="campo">
                        <label>{x.nombre}{i > 0 && ` (${x.factor})`}</label>
                        <input className="input" type="number" inputMode="numeric" min="0" step="1" placeholder="0" value={rep.cant[i] ?? ""}
                          onChange={(e) => setRep(prev => ({ ...prev, cant: { ...prev.cant, [i]: e.target.value } }))} />
                      </div>
                      <div className="campo">
                        <label>Costo c/u (Bs)</label>
                        <input className="input" type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00" value={rep.costo[i] ?? ""}
                          onChange={(e) => setRep(prev => ({ ...prev, costo: { ...prev.costo, [i]: e.target.value } }))} />
                      </div>
                    </div>
                  ))}
                  {total > 0 && <p className="resumen-total">Total: <b>{total}</b> {nombreUnidades(pres[0].nombre)}</p>}
                  <p className="texto-ayuda">Si pones el costo, el costo por unidad se actualiza con el promedio entre lo que había y lo nuevo.</p>
                </div>
              );
            })()}
            <button className="btn btn--primario btn--bloque btn--grande" onClick={confirmarReponer}><FiCheck /> Sumar al stock</button>
          </div>
        </div>
      )}

      {modalAbierto && (
        <div className="modal-overlay">
          <div className="modal-content glass-card large-modal">
            {form.tipo ? (
              <div className={`prod-hero prod-hero--${form.tipo}`}>
                <div className="prod-hero-fila">
                  {editandoId
                    ? <span />
                    : <button type="button" className="prod-hero-volver" onClick={() => setForm(prev => ({ ...prev, tipo: "" }))}><FiChevronLeft /> Cambiar tipo</button>}
                  <button type="button" className="prod-hero-x" onClick={cerrarModal} aria-label="Cerrar"><FiX /></button>
                </div>
                <div className="prod-hero-tit">
                  <span className="prod-hero-ico"><cfg.Icono /></span>
                  <div>
                    <h3>{editandoId ? "Editar producto" : "Nuevo producto"}</h3>
                    <p>{cfg.etiqueta}{form.sinCodigo ? " · Sin código de barras" : ""}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="modal-titulo">
                <h3>{editandoId ? "Editar producto" : "Nuevo producto"}</h3>
                <button type="button" className="btn btn--fantasma btn--icono btn--chico" onClick={cerrarModal} aria-label="Cerrar"><FiX /></button>
              </div>
            )}

            {!form.tipo ? (
              <div className="tipos">
                <h4 className="tipos-pregunta">¿Qué vas a registrar?</h4>
                <div className="tipos-grid">
                  {Object.entries(TIPOS).map(([id, t]) => (
                    <button type="button" key={id} className="tipo-op" onClick={() => elegirTipo(id)}>
                      <span className="tipo-icono"><t.Icono /></span>
                      <b>{t.etiqueta}</b>
                      <small>{t.ejemplo}</small>
                    </button>
                  ))}
                </div>
                <button type="button" className={`tipo-sincodigo ${form.sinCodigo ? "activo" : ""}`} aria-pressed={form.sinCodigo}
                  onClick={() => setForm(prev => ({ ...prev, sinCodigo: !prev.sinCodigo }))}>
                  <LuScanBarcode />
                  <span><b>Producto sin código de barras</b><small>Coca, producto propio, suelto…</small></span>
                  <i className="switch" />
                </button>
              </div>
            ) : (
            <form onSubmit={handleSubmit} className="modal-form" onKeyDown={teclaFormulario} autoComplete="off">
              <div className="pasos">
                {PASOS.map((nombre, i) => (
                  <button type="button" key={nombre} className={`paso ${paso === i + 1 ? "activo" : ""} ${paso > i + 1 ? "hecho" : ""}`} onClick={() => irAPaso(i + 1)}>
                    <span>{paso > i + 1 ? <FiCheck /> : i + 1}</span>{nombre}
                  </button>
                ))}
              </div>

              <div className="paso-cuerpo" ref={cuerpoPaso}>
                {paso === 1 && (
                  <div className="datos-section">
                <div className="foto-upload-section">
                  <div className="foto-marco">
                    <label htmlFor="fotoInput" className="foto-label-box">
                      {fotoPreview ? (
                        <img src={fotoPreview} alt="Vista previa" className="foto-preview" />
                      ) : (
                        <div className="foto-empty">
                          <FiUploadCloud size={40} />
                          <span>Agregar foto</span>
                        </div>
                      )}
                    </label>
                    <button type="button" className="foto-ayuda" onClick={() => setConsejoFoto(true)} aria-label="Cómo tomar la foto" title="Cómo tomar la foto"><FiHelpCircle /></button>
                    {fotoArchivo && <button type="button" className="foto-editar" onClick={() => setEditorArchivo(fotoArchivo)} aria-label="Editar foto" title="Encuadrar y quitar fondo"><FiEdit2 /></button>}
                  </div>
                  <input id="fotoInput" ref={inputGaleria} type="file" accept="image/*" onChange={handleFileChange} style={{ display: "none" }} />
                  <input ref={inputCamara} type="file" accept="image/*" capture="environment" onChange={handleFileChange} style={{ display: "none" }} />
                  <div className="foto-botones">
                    <button type="button" className="btn btn--primario btn--chico" onClick={tomarFoto}><FiCamera /> Cámara</button>
                    <button type="button" className="btn btn--fantasma btn--chico" onClick={() => inputGaleria.current?.click()}><FiImage /> Galería</button>
                  </div>
                </div>

                  {(!form.sinCodigo || editandoId) && (
                  <div className="input-group">
                    <label>Código de barras</label>
                    <div className="campo-con-boton">
                      <input type="text" name="codigoBarras" placeholder="Escanear o escribir"
                        value={form.codigoBarras} onChange={handleChange} onKeyDown={bloquearEnter} />
                      <button type="button" className="btn btn--activo btn--icono" onClick={() => setEscaner("unidad")} aria-label="Escanear con la cámara">
                        <MdQrCodeScanner size={22} />
                      </button>
                    </div>
                  </div>
                  )}

                  </div>
                )}
                {paso === 2 && (
                  <div className="datos-section">
                    {!cfg.categoriaAuto && (
                      <div className="campo">
                        <label>{cfg.claseEtiqueta || "Categoría"}</label>
                        <SelectorCategoria valor={form.categoria} categorias={categorias} crear={crearCategoria} tipo={form.tipo}
                          onChange={(v) => setForm(prev => ({ ...prev, categoria: v }))} onAdministrar={() => setVerCategorias(true)} />
                                              </div>
                    )}
                    <div className="campo">
                      <label className="campo-et">Marca <AyudaCampo texto={cfg.ayudaMarca} /></label>
                      <input className="input" type="text" name="marca" placeholder={cfg.ejemploMarca || "Ej. Coca-Cola"} value={form.marca} onChange={handleChange} />
                    </div>
                    <div className="campo">
                      <label className="campo-et">{cfg.nombreEtiqueta || "Nombre"} <AyudaCampo texto={cfg.ayudaNombre} /></label>
                      <input className="input" type="text" name="nombre" placeholder={cfg.ejemploNombre} value={form.nombre} onChange={handleChange} required />
                    </div>
                    {hermanos.length > 0 && (
                      <div className="aviso-familia">
                        <b>Ya tienes «{hermanos[0].nombre}»:</b> {hermanos.map(h => etiquetaVariante(h)).join(", ")}. Este será otro tamaño de la misma familia.
                      </div>
                    )}

                    {cfg.tamanos && (
                      <div className="campo">
                        <label>Tamaño</label>
                        <div className="cat-chips">
                          {TAMANOS.map(t => (
                            <button type="button" key={t} className={`chip ${form.tamano === t ? "chip--activo" : ""}`} onClick={() => setForm(prev => ({ ...prev, tamano: prev.tamano === t ? "" : t }))}>{t}</button>
                          ))}
                        </div>
                      </div>
                    )}

                    {cfg.medida !== "ninguna" && (
                      <div className="campo">
                        <label>{cfg.medida === "volumen" ? "Contenido" : "Contenido / peso"} {cfg.medida === "opcional" && <small>(opcional)</small>}</label>
                        <div className="campo-con-boton">
                          <input className="input" type="number" inputMode="decimal" step="any" min="0" name="contenido" placeholder={cfg.medida === "volumen" ? "750" : "100"} value={form.contenido} onChange={handleChange} required={cfg.medida === "volumen"} />
                          <select className="input unidad-select" name="unidadMedida" value={form.unidadMedida} onChange={handleChange}>
                            {(cfg.medida === "volumen" ? UNIDADES_VOLUMEN : UNIDADES_PESO).map(u => <option key={u} value={u}>{u}</option>)}
                          </select>
                        </div>
                      </div>
                    )}

                    {cfg.envases.length > 0 && (
                      <div className="campo">
                        <label>Envase</label>
                        <div className="cat-chips">
                          {cfg.envases.map(e => (
                            <button type="button" key={e} className={`chip ${form.envase === e ? "chip--activo" : ""}`} onClick={() => setForm(prev => ({ ...prev, envase: e }))}>{e}</button>
                          ))}
                        </div>
                        {form.envase === "Otro" && (
                          <input className="input" type="text" maxLength={24} placeholder="Escribe el envase (ej. Barrica, Sachet)" value={form.envaseOtro}
                            onChange={(e) => setForm(prev => ({ ...prev, envaseOtro: e.target.value }))} onKeyDown={bloquearEnter} autoFocus />
                        )}
                      </div>
                    )}
                  </div>
                )}

                {paso === 3 && <PasoPresentaciones cfg={cfg} form={form} setForm={setForm} editando={Boolean(editandoId)} />}
                {paso === 4 && <PasoCompra form={form} setForm={setForm} editando={Boolean(editandoId)} />}
                {paso === 5 && <PasoPrecios sinCodigo={form.sinCodigo && !editandoId} form={form} setForm={setForm} editando={Boolean(editandoId)} onEscanear={(i) => setEscaner(`nivel:${i}`)} />}
              </div>

              {!editandoId && paso >= 2 && paso < PASOS.length && (
                <button type="button" className="enlace-guardar" onClick={guardarRapido} disabled={guardando}>
                  {guardando ? "Guardando..." : <><FiSave /> Guardar y completar después</>}
                </button>
              )}
              <div className="modal-actions">
                <button type="button" className="btn btn--fantasma" onClick={paso === 1 ? cerrarModal : () => setPaso(paso - 1)} disabled={guardando}>
                  {paso === 1 ? "Cancelar" : <><FiChevronLeft /> Atrás</>}
                </button>
                {paso < PASOS.length ? (
                  <button key="sig" type="button" className="btn btn--primario" onClick={siguiente}>Siguiente <FiChevronRight /></button>
                ) : (
                  <button key="guardar" type="submit" className="btn btn--primario" disabled={guardando}>
                    {guardando ? "Guardando..." : <><FiCheck /> Guardar</>}
                  </button>
                )}
              </div>
            </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

Inventario.propTypes = { modoCompra: PropTypes.shape({ codigoInicial: PropTypes.string, onCreado: PropTypes.func.isRequired, onCerrar: PropTypes.func.isRequired }) };

export default Inventario;
