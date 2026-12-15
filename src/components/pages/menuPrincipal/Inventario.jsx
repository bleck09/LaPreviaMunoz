import React, { useState, useEffect, useRef, useCallback } from "react";
import { db } from "../../../firebase";
import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc, Timestamp, increment } from "firebase/firestore";
import toast from "react-hot-toast";
import { FiCamera, FiPlus, FiEdit2, FiTrash2, FiSearch, FiImage, FiUploadCloud, FiCheck, FiChevronLeft, FiChevronRight, FiX, FiTag, FiPackage, FiCopy, FiHelpCircle } from "react-icons/fi";
import { MdQrCodeScanner } from "react-icons/md";
import { LuScanBarcode } from "react-icons/lu";
import EscanerCodigo from "../../utils/EscanerCodigo";
import { comprimirImagen } from "../../utils/imagenes";
import EditorFoto from "../../utils/EditorFoto";
import { useCategorias } from "../../utils/useCategorias";
import { SelectorCategoria, GestorCategorias } from "../../utils/Categorias";
import GuiaFoto from "../../utils/GuiaFoto";
import { TIPOS, TAMANOS, plural, inferirTipo, claveFamilia, etiquetaVariante, coincideBusqueda, agruparProductos, llevaStock, generarCodigoInterno } from "../../utils/productos";
import "./Inventario.css";

const FORM_VACIO = {
  sinCodigo: false, // producto sin código de barras: se le crea uno interno
  tipo: "", // licor | cerveza | sinalcohol | cigarro | snack | otro (se elige al empezar)
  tamano: "", // Pequeña | Mediana | Grande (opcional)
  controlaStock: true,
  costoSuelta: "", // costo de cada unidad suelta comprada (si cuesta distinto al del paquete)
  nombre: "",
  marca: "",
  categoria: "",
  contenido: "", // número: 750, 1, 355...
  unidadMedida: "ml", // ml, L, cl, g, kg
  envase: "Botella", // uno de la lista del tipo, o "Otro" + texto libre
  envaseOtro: "", // nombre del envase cuando eliges "Otro"
  tipoPaquete: "Caja", // Caja, Pack, Bandeja...
  stockPaquetes: "", // cuántos paquetes completos hay/compraste
  stockSueltas: "", // más las unidades sueltas
  codigoBarras: "", // código de la unidad
  codigoCaja: "", // código de la caja/paquete (opcional)
  costoPaquete: "", // Cuánto costó la caja/docena
  unidadesPaquete: "1", // Cuántas unidades trae (por defecto 1)
  costoUnitario: "0.00",
  margen: "20", // 20% por defecto
  precioVenta: "0.00", // precio por unidad
  precioCaja: "", // precio de venta por caja (mayor, opcional)
  stockMinimo: "5", // Aviso de stock bajo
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

const Inventario = () => {
  const { categorias, sinPermiso, crear: crearCategoria, renombrar, eliminar } = useCategorias();
  const [verCategorias, setVerCategorias] = useState(false);
  const [reponiendo, setReponiendo] = useState(null); // producto al que se le suma stock
  const [rep, setRep] = useState({ paq: "", sue: "", costoPaq: "", costoSue: "" }); // lo que llegó al reponer
  const [productos, setProductos] = useState([]);
  const [busqueda, setBusqueda] = useState("");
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
  }, []);

  // ==========================================
  // MOTOR MATEMÁTICO DE PRECIOS
  // ==========================================
  const calcularPrecios = (campo, valor, estadoActual) => {
    const nuevoEstado = { ...estadoActual, [campo]: valor };
    if (!["costoPaquete", "costoSuelta", "stockPaquetes", "stockSueltas", "unidadesPaquete", "margen", "precioVenta"].includes(campo)) return nuevoEstado;

    const upp = parseFloat(nuevoEstado.unidadesPaquete) || 1;
    const margen = parseFloat(nuevoEstado.margen) || 0;
    const precioManual = parseFloat(nuevoEstado.precioVenta) || 0;
    const costoPaq = parseFloat(nuevoEstado.costoPaquete) || 0;

    // Costo por unidad = promedio de lo que pagaste: paquetes a su precio y sueltas al suyo (si no lo pones, igual que dentro del paquete)
    let costoUni;
    if (upp <= 1) {
      costoUni = costoPaq;
    } else {
      const porUnidadPaquete = costoPaq / upp;
      const N = parseFloat(nuevoEstado.stockPaquetes) || 0;
      const M = parseFloat(nuevoEstado.stockSueltas) || 0;
      const costoSuelta = nuevoEstado.costoSuelta === "" ? porUnidadPaquete : (parseFloat(nuevoEstado.costoSuelta) || 0);
      const unidades = N * upp + M;
      costoUni = unidades > 0 ? (N * costoPaq + M * costoSuelta) / unidades : porUnidadPaquete;
    }
    nuevoEstado.costoUnitario = costoUni.toFixed(2);

    if (campo !== "precioVenta") {
      nuevoEstado.precioVenta = Math.ceil(costoUni + costoUni * (margen / 100)).toFixed(2);
    } else if (costoUni > 0) {
      nuevoEstado.margen = (((precioManual - costoUni) / costoUni) * 100).toFixed(2);
    }
    return nuevoEstado;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    // Al editar un producto, cambiar el stock no debe recalcular su costo promedio ni su precio
    if (editandoId && ["stockPaquetes", "stockSueltas", "costoSuelta"].includes(name)) { setForm(prev => ({ ...prev, [name]: value })); return; }
    setForm(prev => calcularPrecios(name, value, prev));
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
    productos.find(p => p.codigoBarras === codigo || p.codigoCaja === codigo);

  const PASOS = ["Producto", "Detalles", "Compra", "Precios"];
  // Valida los campos obligatorios del paso actual antes de avanzar
  const pasoValido = () => {
    const campos = cuerpoPaso.current?.querySelectorAll("input, select") || [];
    for (const c of campos) if (!c.checkValidity()) { c.reportValidity(); return false; }
    if (paso === 2 && !form.categoria) { toast.error("Elige una categoría o crea una nueva."); return false; }
    return true;
  };
  const siguiente = () => { if (pasoValido()) setPaso(p => Math.min(4, p + 1)); };
  const irAPaso = (n) => { if (n <= paso || pasoValido()) setPaso(n); };
  // Enter avanza de paso (y no guarda por error) hasta llegar al último
  const teclaFormulario = (e) => {
    if (e.key === "Enter" && e.target.tagName === "INPUT" && paso < 4) { e.preventDefault(); siguiente(); }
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
    setForm(prev => calcularPrecios("unidadesPaquete", String(c.comunes[0]), {
      ...prev,
      tipo: t,
      unidadMedida: c.unidad || "ml",
      envase: c.envase,
      tipoPaquete: c.paquete,
      categoria: c.categoriaAuto || c.categoria || "", // cigarros y «otro» ya traen su categoría; el resto la elige
      controlaStock: !c.sinStockPorDefecto,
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
      tipoPaquete: p.tipoPaquete || "Caja",
      unidadesPaquete: String(p.unidadesPaquete || 1),
      margen: String(p.margen ?? 20),
      controlaStock: llevaStock(p),
      stockMinimo: String(p.stockMinimo ?? 5)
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
      tipoPaquete: producto.tipoPaquete || "Caja",
      codigoBarras: producto.codigoBarras || "",
      codigoCaja: producto.codigoCaja || "",
      costoPaquete: producto.costoPaquete ?? "",
      unidadesPaquete: producto.unidadesPaquete || "1",
      costoUnitario: producto.costoUnitario ?? "0.00",
      margen: producto.margen ?? "20",
      precioVenta: producto.precioVenta ?? "0.00",
      precioCaja: producto.precioCaja ?? "",
      ...(() => {
        const u = Number(producto.unidadesPaquete) || 1, st = Math.max(0, Number(producto.stockUnidades) || 0);
        return u > 1 ? { stockPaquetes: String(Math.floor(st / u)), stockSueltas: String(st % u) } : { stockPaquetes: "", stockSueltas: String(st) };
      })(),
      stockMinimo: producto.stockMinimo ?? "5",
      fotoUrl: producto.fotoUrl || ""
    });
    setFotoArchivo(null);
    setFotoFinal(null);
    setFotoPreview(producto.fotoUrl || null);
    setModalAbierto(true);
  };

  const alEscanear = (codigo) => {
    const modo = escaner;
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
    } else if (modo === "caja") {
      setForm(prev => ({ ...prev, codigoCaja: codigo }));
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
  const handleSubmit = async (e) => {
    e.preventDefault();
    // Sin código de barras: se asigna un código interno para que el producto igual se pueda buscar y escanear
    const escrito = form.codigoBarras.trim();
    const codigoBarras = form.sinCodigo
      ? (escrito.startsWith("LPM-") ? escrito : generarCodigoInterno(productos.map(p => p.codigoBarras)))
      : escrito || generarCodigoInterno(productos.map(p => p.codigoBarras));
    const codigoCaja = form.codigoCaja.trim();

    if (codigoBarras && codigoBarras === codigoCaja) {
      toast.error("El código de la unidad y el de la caja deben ser distintos.");
      return;
    }
    const repetido = productos.find(p =>
      p.id !== editandoId &&
      [codigoBarras, codigoCaja].filter(Boolean).some(c => p.codigoBarras === c || p.codigoCaja === c)
    );
    if (repetido) {
      toast.error(`Ese código ya está en "${repetido.nombre}".`);
      return;
    }

    setGuardando(true);
    try {
      let imagen = form.fotoUrl;
      if (fotoArchivo) imagen = fotoFinal || await comprimirImagen(fotoArchivo);

      const conStock = form.controlaStock;
      const tieneMedida = TIPOS[form.tipo]?.medida !== "ninguna" && parseFloat(form.contenido) > 0;
      const stockFinal = !conStock ? 0 : Math.round(unidadesTotales);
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
        tipoPaquete: form.tipoPaquete,
        presentacion: tieneMedida ? `${parseFloat(form.contenido)} ${form.unidadMedida}` : "",
        codigoBarras,
        codigoCaja,
        costoPaquete: parseFloat(form.costoPaquete) || 0,
        unidadesPaquete: parseInt(form.unidadesPaquete) || 1,
        costoUnitario: parseFloat(form.costoUnitario) || 0,
        margen: parseFloat(form.margen) || 0,
        precioVenta: parseFloat(form.precioVenta) || 0,
        precioCaja: parseFloat(form.precioCaja) || 0,
        stockUnidades: stockFinal,
        stockMinimo: parseInt(form.stockMinimo) || 0,
        fotoUrl: imagen,
        actualizado: Timestamp.now()
      };

      if (editandoId) {
        await updateDoc(doc(db, "inventario", editandoId), datosProducto);
        toast.success("Producto actualizado 📦");
      } else {
        await addDoc(collection(db, "inventario"), { ...datosProducto, creado: Timestamp.now() });
        toast.success("Producto registrado 🚀");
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

  const abrirReponer = (p) => { setReponiendo(p); setRep({ paq: "", sue: "", costoPaq: "", costoSue: "" }); };
  const confirmarReponer = async () => {
    const u = Number(reponiendo.unidadesPaquete) || 1;
    const N = u > 1 ? parseFloat(rep.paq) || 0 : 0;
    const M = parseFloat(rep.sue) || 0;
    const unidades = Math.round(N * u + M);
    if (!(unidades > 0)) { toast.error("Escribe cuánto llegó."); return; }
    const cambios = { stockUnidades: increment(unidades), actualizado: Timestamp.now() };
    // Si pones lo que pagaste, el costo por unidad pasa a ser el promedio entre lo que había y lo que llegó
    const cp = parseFloat(rep.costoPaq), cs = parseFloat(rep.costoSue);
    const hayCosto = (N > 0 && !isNaN(cp)) || (M > 0 && !isNaN(cs)) || (M > 0 && u === 1 && !isNaN(cp));
    if (hayCosto) {
      const costoViejo = Number(reponiendo.costoUnitario) || 0;
      const porUnidad = (x) => (u > 1 ? x / u : x);
      const gastoPaq = N * (!isNaN(cp) ? cp : costoViejo * u);
      const gastoSue = M * (!isNaN(cs) ? cs : (!isNaN(cp) ? porUnidad(cp) : costoViejo));
      const hay = Math.max(0, Number(reponiendo.stockUnidades) || 0);
      cambios.costoUnitario = Number((((hay * costoViejo) + gastoPaq + gastoSue) / (hay + unidades)).toFixed(2));
      if (!isNaN(cp)) cambios.costoPaquete = cp;
    }
    try {
      await updateDoc(doc(db, "inventario", reponiendo.id), cambios);
      toast.success(`+${unidades} unidades de ${reponiendo.nombre}`);
      setReponiendo(null);
      obtenerInventario();
    } catch {
      toast.error("No se pudo actualizar el stock.");
    }
  };

  const eliminarProducto = async (id) => {
    if (window.confirm("¿Eliminar este producto permanentemente?")) {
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
  };

  const productosFiltrados = productos.filter(p => coincideBusqueda(p, busqueda));
  const grupos = agruparProductos(productosFiltrados);
  const cfg = TIPOS[form.tipo] || TIPOS.otro;
  // Otros tamaños ya registrados con el mismo nombre (para avisar y no duplicar)
  const hermanos = form.nombre.trim()
    ? productos.filter(p => p.id !== editandoId && claveFamilia(p) === claveFamilia({ nombre: form.nombre, marca: form.marca }))
    : [];

  // Paquetes y sueltas del formulario → unidades totales
  const upp = parseInt(form.unidadesPaquete) || 1;
  const conPaquete = upp > 1;
  const unidadesTotales = (conPaquete ? (parseFloat(form.stockPaquetes) || 0) * upp : 0) + (parseFloat(form.stockSueltas) || 0);
  const nombrePaquete = form.tipoPaquete.toLowerCase();
  const unidadPlural = cfg.unidadPlural || "unidades";

  const tarjeta = (p, enGrupo) => {
    const lleva = llevaStock(p);
    const bajo = lleva && Number(p.stockUnidades) <= Number(p.stockMinimo ?? 5);
    return (
      <div key={p.id} className="prod-card">
        <div className="prod-foto">
          {p.fotoUrl ? <img src={p.fotoUrl} alt={p.nombre} /> : <FiImage />}
        </div>
        <div className="prod-info">
          <strong className="prod-nombre">{enGrupo ? etiquetaVariante(p) : `${p.marca ? `${p.marca} · ` : ""}${p.nombre}`}</strong>
          <span className="prod-detalle">{enGrupo ? p.categoria : [p.categoria, [p.tamano, p.presentacion].filter(Boolean).join(" ")].filter(Boolean).join(" · ")}</span>
          {p.codigoBarras && <span className="prod-codigo">{p.codigoBarras}</span>}
          <div className="prod-precios">
            <span className="precio-venta-cell">Bs {Number(p.precioVenta).toFixed(2)}</span>
            {Number(p.precioCaja) > 0 && <span className="prod-caja">{p.tipoPaquete || "Caja"} Bs {Number(p.precioCaja).toFixed(2)}</span>}
          </div>
        </div>
        <div className="prod-lado">
          <span className={`stock-badge ${bajo ? "low-stock" : "normal-stock"}`}>{lleva ? p.stockUnidades : "∞"}</span>
          <div className="action-buttons">
            {lleva && <button className="btn btn--activo btn--icono btn--chico" onClick={() => abrirReponer(p)} aria-label="Reponer stock" title="Reponer stock"><FiPackage /></button>}
            <button className="btn btn--fantasma btn--icono btn--chico" onClick={() => abrirOtroTamano(p)} aria-label="Crear otro tamaño" title="Crear otro tamaño"><FiCopy /></button>
            <button className="btn btn--fantasma btn--icono btn--chico" onClick={() => abrirEditar(p)} aria-label="Editar"><FiEdit2 /></button>
            <button className="btn btn--peligro btn--icono btn--chico" onClick={() => eliminarProducto(p.id)} aria-label="Eliminar"><FiTrash2 /></button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="inventario-container">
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

      <div className="buscador buscador--accion mb-4">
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

      <div className="prod-grid">
        {cargando ? (
          <p className="prod-vacio">Cargando datos...</p>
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

      {escaner && <EscanerCodigo
          onDetect={alEscanear}
          onClose={() => setEscaner(null)}
          mensaje={escaner === "nuevo" ? "Escanea el código del producto nuevo" : ""}
        />}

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
              const u = Number(reponiendo.unidadesPaquete) || 1;
              const paq = (reponiendo.tipoPaquete || "Caja").toLowerCase();
              const total = Math.round((u > 1 ? (parseFloat(rep.paq) || 0) * u : 0) + (parseFloat(rep.sue) || 0));
              const campo = (clave, etiqueta, ph = "0", dec = false) => (
                <div className="campo">
                  <label>{etiqueta}</label>
                  <input className="input" type="number" inputMode={dec ? "decimal" : "numeric"} step={dec ? "0.01" : "1"} min="0" placeholder={ph} value={rep[clave]} onChange={(e) => setRep(prev => ({ ...prev, [clave]: e.target.value }))} />
                </div>
              );
              return (
                <div className="reponer-campos">
                  <h4>¿Qué llegó?</h4>
                  <div className="form-row">
                    {u > 1 && campo("paq", plural(reponiendo.tipoPaquete || "Caja"))}
                    {campo("sue", u > 1 ? "Unidades sueltas" : "Cantidad")}
                  </div>
                  {total > 0 && <p className="resumen-total">Total: <b>{total}</b> unidades</p>}
                  <h4>¿A cuánto lo compraste? <small>(opcional)</small></h4>
                  <div className="form-row">
                    {u > 1 && campo("costoPaq", `Por ${paq} (Bs)`, "0.00", true)}
                    {campo(u > 1 ? "costoSue" : "costoPaq", u > 1 ? "Por unidad suelta (Bs)" : "Por unidad (Bs)", "0.00", true)}
                  </div>
                  <p className="texto-ayuda">Si lo llenas, el costo por unidad se actualiza con el promedio entre lo que había y lo nuevo.</p>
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
            <div className="modal-titulo">
              <h3>{editandoId ? "Editar producto" : "Nuevo producto"}</h3>
              <button type="button" className="btn btn--fantasma btn--icono btn--chico" onClick={cerrarModal} aria-label="Cerrar"><FiX /></button>
            </div>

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
                <div className="modal-actions"><button type="button" className="btn btn--fantasma" onClick={cerrarModal}>Cancelar</button></div>
              </div>
            ) : (
            <form onSubmit={handleSubmit} className="modal-form" onKeyDown={teclaFormulario}>
              {editandoId ? (
                <span className="tipo-actual"><cfg.Icono /> {cfg.etiqueta}</span>
              ) : (
                <button type="button" className="tipo-actual" onClick={() => setForm(prev => ({ ...prev, tipo: "" }))} title="Cambiar el tipo">
                  <cfg.Icono /> {cfg.etiqueta} <small>cambiar</small>
                </button>
              )}
              {form.sinCodigo && <span className="tipo-actual tipo-actual--codigo"><LuScanBarcode /> Sin código</span>}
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
                          <span>Toca para elegir de la galería</span>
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

                  {!form.sinCodigo && (
                  <div className="input-group">
                    <label>Código de barras <small>(opcional)</small></label>
                    <div className="campo-con-boton">
                      <input type="text" name="codigoBarras" placeholder="Escanea o escribe el código"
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
                    <div className="form-row">
                      <div className="campo">
                        <label>Nombre</label>
                        <input className="input" type="text" name="nombre" placeholder={cfg.ejemploNombre} value={form.nombre} onChange={handleChange} required />
                      </div>
                      <div className="campo">
                        <label>Marca <small>(opcional)</small></label>
                        <input className="input" type="text" name="marca" placeholder="Ej. Coca-Cola" value={form.marca} onChange={handleChange} />
                      </div>
                    </div>
                    <p className="texto-ayuda">Escribe solo el nombre, sin el tamaño. Los tamaños del mismo nombre se agrupan solos.</p>
                    {hermanos.length > 0 && (
                      <div className="aviso-familia">
                        <b>Ya tienes «{hermanos[0].nombre}»:</b> {hermanos.map(h => etiquetaVariante(h)).join(", ")}. Este será otro tamaño de la misma familia.
                      </div>
                    )}

                    {!cfg.categoriaAuto && (
                      <div className="campo">
                        <label>Categoría {cfg.categoria && <small>(opcional)</small>}</label>
                        <SelectorCategoria valor={form.categoria} categorias={categorias} crear={crearCategoria} tipo={form.tipo}
                          onChange={(v) => setForm(prev => ({ ...prev, categoria: v }))} onAdministrar={() => setVerCategorias(true)} />
                      </div>
                    )}

                    {cfg.tamanos && (
                      <div className="campo">
                        <label>Tamaño <small>(opcional)</small></label>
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

                {paso === 3 && (
                  <div className="datos-section">
                    <section className="seccion">
                      <h4>¿Cómo viene?</h4>
                      <div className="campo">
                        <label>Se compra en</label>
                        <div className="cat-chips">
                          {cfg.paquetes.map(t => (
                            <button type="button" key={t} className={`chip ${form.tipoPaquete === t ? "chip--activo" : ""}`} onClick={() => setForm(prev => ({ ...prev, tipoPaquete: t }))}>{t}</button>
                          ))}
                        </div>
                      </div>
                      <div className="campo">
                        <label>{conPaquete ? `Cuántas ${unidadPlural} trae cada ${nombrePaquete}` : `Cuántas ${unidadPlural} por paquete`}</label>
                        <div className="cat-chips">
                          {[...new Set([1, ...cfg.comunes])].sort((a, b) => a - b).map(n => (
                            <button type="button" key={n} className={`chip ${String(form.unidadesPaquete) === String(n) ? "chip--activo" : ""}`}
                              onClick={() => setForm(prev => calcularPrecios("unidadesPaquete", String(n), prev))}>{n === 1 ? "No viene en paquete" : n}</button>
                          ))}
                          <input className="input unidades-otro" type="number" inputMode="numeric" min="1" name="unidadesPaquete" value={form.unidadesPaquete} onChange={handleChange} required aria-label="Otra cantidad" />
                        </div>
                        <p className="texto-ayuda">{cfg.ayudaPaquete || `Ej. una caja de Coca-Cola trae 6 botellas. Así podrás comprar y vender por ${conPaquete ? nombrePaquete : "paquete"} o por unidad.`}</p>
                      </div>
                    </section>

                    <section className="seccion">
                      <div className="seccion-cab">
                        <h4>{editandoId ? "Stock actual" : "¿Cuánto compraste?"}</h4>
                        <label className="interruptor">
                          <input type="checkbox" checked={form.controlaStock} onChange={(e) => setForm(prev => ({ ...prev, controlaStock: e.target.checked }))} />
                          <i /> <span>Controlar stock</span>
                        </label>
                      </div>

                      {form.controlaStock ? (
                        <>
                          {conPaquete ? (
                            <>
                              <p className="seccion-sub">Puedes mezclar: por ejemplo 5 {plural(nombrePaquete)} y 3 {unidadPlural} sueltas.</p>
                              <div className="form-row">
                                <div className="campo">
                                  <label>{plural(form.tipoPaquete)}</label>
                                  <input className="input" type="number" inputMode="numeric" min="0" name="stockPaquetes" placeholder="0" value={form.stockPaquetes} onChange={handleChange} />
                                </div>
                                <div className="campo">
                                  <label>{unidadPlural[0].toUpperCase() + unidadPlural.slice(1)} sueltas</label>
                                  <input className="input" type="number" inputMode="numeric" min="0" name="stockSueltas" placeholder="0" value={form.stockSueltas} onChange={handleChange} />
                                </div>
                              </div>
                              <p className="resumen-total">Total: <b>{Math.round(unidadesTotales)}</b> {unidadPlural}</p>
                            </>
                          ) : (
                            <div className="campo">
                              <label>Cantidad</label>
                              <input className="input" type="number" inputMode="numeric" min="0" name="stockSueltas" placeholder="0" value={form.stockSueltas} onChange={handleChange} />
                            </div>
                          )}
                          <div className="campo">
                            <label>Avisar cuando queden <small>(o menos)</small></label>
                            <input className="input" type="number" inputMode="numeric" min="0" name="stockMinimo" value={form.stockMinimo} onChange={handleChange} />
                          </div>
                        </>
                      ) : (
                        <p className="seccion-sub">No se llevará la cuenta de cuántos hay: siempre se podrá vender.</p>
                      )}
                    </section>

                    <section className="seccion">
                      <h4>{editandoId ? "Costo" : "¿Cuánto pagaste?"}</h4>
                      <div className="campo">
                        <label>{conPaquete ? `Costo de cada ${nombrePaquete} (Bs)` : "Costo por unidad (Bs)"}</label>
                        <input className="input" type="number" inputMode="decimal" step="0.01" min="0" name="costoPaquete" placeholder="0.00" value={form.costoPaquete} onChange={handleChange} required />
                      </div>
                      {!editandoId && conPaquete && form.controlaStock && (parseFloat(form.stockSueltas) || 0) > 0 && (
                        <div className="campo">
                          <label>Costo de cada unidad suelta (Bs) <small>(si cuesta distinto)</small></label>
                          <input className="input" type="number" inputMode="decimal" step="0.01" min="0" name="costoSuelta" placeholder={(((parseFloat(form.costoPaquete) || 0) / upp) || 0).toFixed(2)} value={form.costoSuelta} onChange={handleChange} />
                        </div>
                      )}
                      <p className="resumen-total">Costo promedio por unidad: <b>Bs {form.costoUnitario}</b></p>
                    </section>
                  </div>
                )}

                {paso === 4 && (
                  <div className="datos-section">
                    <div className="box-resaltada ganancia-box">
                      <h4>Precio por unidad</h4>
                      <div className="form-row">
                        <div className="campo">
                          <label>Margen (%)</label>
                          <input className="input" type="number" inputMode="decimal" step="0.01" name="margen" value={form.margen} onChange={handleChange} required />
                        </div>
                        <div className="campo">
                          <label>Precio de venta (Bs)</label>
                          <input className="input price-input-highlight" type="number" inputMode="decimal" step="0.01" name="precioVenta" value={form.precioVenta} onChange={handleChange} required />
                        </div>
                      </div>
                      <p className="texto-ayuda">Ganas <span className="highlight-text">Bs {((parseFloat(form.precioVenta) || 0) - (parseFloat(form.costoUnitario) || 0)).toFixed(2)}</span> por unidad.</p>
                    </div>

                    {(parseInt(form.unidadesPaquete) || 1) > 1 && (
                      <div className="box-resaltada">
                        <h4>Venta por {form.tipoPaquete.toLowerCase()} <small>(opcional)</small></h4>
                        <div className="campo">
                          <label>Precio del {form.tipoPaquete.toLowerCase()} (Bs)</label>
                          <div className="campo-con-boton">
                            <input className="input" type="number" inputMode="decimal" step="0.01" name="precioCaja" placeholder="Vacío si no vende por paquete" value={form.precioCaja} onChange={handleChange} />
                            <button type="button" className="btn btn--fantasma" onClick={() => setForm(prev => ({ ...prev, precioCaja: Math.ceil((parseFloat(prev.costoPaquete) || 0) * (1 + (parseFloat(prev.margen) || 0) / 100)).toFixed(2) }))}>Sugerir</button>
                          </div>
                        </div>
                        <div className="campo">
                          <label>Código de barras del {form.tipoPaquete.toLowerCase()}</label>
                          <div className="campo-con-boton">
                            <input className="input" type="text" inputMode="numeric" name="codigoCaja" placeholder="Opcional"
                              value={form.codigoCaja} onChange={handleChange} onKeyDown={bloquearEnter} />
                            <button type="button" className="btn btn--activo btn--icono" onClick={() => setEscaner("caja")} aria-label="Escanear código del paquete">
                              <MdQrCodeScanner size={22} />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn--fantasma" onClick={paso === 1 ? cerrarModal : () => setPaso(paso - 1)} disabled={guardando}>
                  {paso === 1 ? "Cancelar" : <><FiChevronLeft /> Atrás</>}
                </button>
                {paso < 4 ? (
                  <button type="button" className="btn btn--primario" onClick={siguiente}>Siguiente <FiChevronRight /></button>
                ) : (
                  <button type="submit" className="btn btn--primario" disabled={guardando}>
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

export default Inventario;
