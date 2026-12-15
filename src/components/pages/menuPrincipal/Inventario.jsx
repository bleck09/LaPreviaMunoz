import React, { useState, useEffect, useRef } from "react";
import { db } from "../../../firebase";
import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc, Timestamp } from "firebase/firestore";
import toast from "react-hot-toast";
import { FiPlus, FiEdit2, FiTrash2, FiSearch, FiImage, FiUploadCloud, FiCheck, FiChevronLeft, FiChevronRight, FiX } from "react-icons/fi";
import { MdQrCodeScanner } from "react-icons/md";
import EscanerCodigo from "../../utils/EscanerCodigo";
import { comprimirImagen, quitarFondo } from "../../utils/imagenes";
import "./Inventario.css";

const FORM_VACIO = {
  nombre: "",
  categoria: "Licores",
  presentacion: "", // 750ml, 1L, lata 355ml...
  codigoBarras: "", // código de la unidad
  codigoCaja: "", // código de la caja/paquete (opcional)
  costoPaquete: "", // Cuánto costó la caja/docena
  unidadesPaquete: "1", // Cuántas unidades trae (por defecto 1)
  costoUnitario: "0.00",
  margen: "20", // 20% por defecto
  precioVenta: "0.00", // precio por unidad
  precioCaja: "", // precio de venta por caja (mayor, opcional)
  stockUnidades: "", // Stock actual en unidades sueltas
  stockMinimo: "5", // Aviso de stock bajo
  fotoUrl: ""
};

const Inventario = () => {
  const [productos, setProductos] = useState([]);
  const [busqueda, setBusqueda] = useState("");
  const [cargando, setCargando] = useState(true);

  // Modal, escáner y formulario
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [fotoArchivo, setFotoArchivo] = useState(null);
  const [fotoPreview, setFotoPreview] = useState(null);
  const [sinFondo, setSinFondo] = useState(true);   // quitar fondo liso de la foto nueva
  const [tolerancia, setTolerancia] = useState(45);
  const [fotoFinal, setFotoFinal] = useState(null);  // foto ya procesada (data URL) lista para guardar
  const [procesando, setProcesando] = useState(false);
  const [paso, setPaso] = useState(1);
  const cuerpoPaso = useRef(null);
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
    if (!["costoPaquete", "unidadesPaquete", "margen", "precioVenta"].includes(campo)) return nuevoEstado;

    const costoPaq = parseFloat(nuevoEstado.costoPaquete) || 0;
    const unidPaq = parseFloat(nuevoEstado.unidadesPaquete) || 1;
    const margen = parseFloat(nuevoEstado.margen) || 0;
    const precioManual = parseFloat(nuevoEstado.precioVenta) || 0;

    const costoUni = costoPaq / unidPaq;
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
    setForm(prev => calcularPrecios(name, value, prev));
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setFotoArchivo(file);
      setFotoPreview(URL.createObjectURL(file));
    }
    e.target.value = ""; // permite volver a elegir la misma foto
  };

  // Procesa la foto nueva (quita el fondo o solo la comprime) cada vez que cambia el archivo u opciones
  const turno = useRef(0);
  useEffect(() => {
    if (!fotoArchivo) { setFotoFinal(null); return; }
    const mio = ++turno.current;
    setProcesando(true);
    const t = setTimeout(async () => {
      try {
        const resultado = sinFondo ? await quitarFondo(fotoArchivo, tolerancia) : await comprimirImagen(fotoArchivo);
        if (mio === turno.current) { setFotoFinal(resultado); setFotoPreview(resultado); }
      } catch (err) {
        if (mio === turno.current) {
          toast.error(err.message || "No se pudo procesar la foto");
          setFotoFinal(null);
        }
      } finally {
        if (mio === turno.current) setProcesando(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [fotoArchivo, sinFondo, tolerancia]);

  // ==========================================
  // CÓDIGOS DE BARRAS
  // ==========================================
  const buscarPorCodigo = (codigo) =>
    productos.find(p => p.codigoBarras === codigo || p.codigoCaja === codigo);

  const PASOS = ["Producto", "Detalles", "Precios"];
  // Valida los campos obligatorios del paso actual antes de avanzar
  const pasoValido = () => {
    const campos = cuerpoPaso.current?.querySelectorAll("input, select") || [];
    for (const c of campos) if (!c.checkValidity()) { c.reportValidity(); return false; }
    return true;
  };
  const siguiente = () => { if (pasoValido()) setPaso(p => Math.min(3, p + 1)); };
  const irAPaso = (n) => { if (n <= paso || pasoValido()) setPaso(n); };
  // Enter avanza de paso (y no guarda por error) hasta llegar al último
  const teclaFormulario = (e) => {
    if (e.key === "Enter" && e.target.tagName === "INPUT" && paso < 3) { e.preventDefault(); siguiente(); }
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

  const abrirEditar = (producto) => {
    setPaso(1);
    setEditandoId(producto.id);
    setForm({
      ...FORM_VACIO,
      nombre: producto.nombre || "",
      categoria: producto.categoria || "Licores",
      presentacion: producto.presentacion || "",
      codigoBarras: producto.codigoBarras || "",
      codigoCaja: producto.codigoCaja || "",
      costoPaquete: producto.costoPaquete ?? "",
      unidadesPaquete: producto.unidadesPaquete || "1",
      costoUnitario: producto.costoUnitario ?? "0.00",
      margen: producto.margen ?? "20",
      precioVenta: producto.precioVenta ?? "0.00",
      precioCaja: producto.precioCaja ?? "",
      stockUnidades: producto.stockUnidades ?? "",
      stockMinimo: producto.stockMinimo ?? "5",
      fotoUrl: producto.fotoUrl || ""
    });
    setFotoArchivo(null);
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
    const codigoBarras = form.codigoBarras.trim();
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

      const datosProducto = {
        nombre: form.nombre.trim(),
        categoria: form.categoria.trim(),
        presentacion: form.presentacion.trim(),
        codigoBarras,
        codigoCaja,
        costoPaquete: parseFloat(form.costoPaquete) || 0,
        unidadesPaquete: parseInt(form.unidadesPaquete) || 1,
        costoUnitario: parseFloat(form.costoUnitario) || 0,
        margen: parseFloat(form.margen) || 0,
        precioVenta: parseFloat(form.precioVenta) || 0,
        precioCaja: parseFloat(form.precioCaja) || 0,
        stockUnidades: parseInt(form.stockUnidades) || 0,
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

  const q = busqueda.trim().toLowerCase();
  const productosFiltrados = productos.filter(p =>
    (p.nombre || "").toLowerCase().includes(q) ||
    (p.categoria || "").toLowerCase().includes(q) ||
    (p.codigoBarras || "").includes(q) ||
    (p.codigoCaja || "").includes(q)
  );

  return (
    <div className="inventario-container">
      <div className="inventario-header">
        <div>
          <h2>Productos y <span>Stock</span></h2>
          <p>{productos.length} productos registrados</p>
        </div>
        <div className="inv-acciones solo-pc">
          <button className="btn-outline-glass" onClick={() => setEscaner("buscar")}>
            <MdQrCodeScanner size={20} /> Escanear
          </button>
          <button className="btn-cyan-glow" onClick={() => setEscaner("nuevo")}>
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
          productosFiltrados.map((p) => {
            const bajo = Number(p.stockUnidades) <= Number(p.stockMinimo ?? 5);
            return (
              <div key={p.id} className="prod-card">
                <div className="prod-foto">
                  {p.fotoUrl ? <img src={p.fotoUrl} alt={p.nombre} /> : <FiImage />}
                </div>
                <div className="prod-info">
                  <strong className="prod-nombre">{p.nombre}</strong>
                  <span className="prod-detalle">{p.categoria}{p.presentacion ? ` · ${p.presentacion}` : ""}</span>
                  {p.codigoBarras && <span className="prod-codigo">{p.codigoBarras}</span>}
                  <div className="prod-precios">
                    <span className="precio-venta-cell">Bs {Number(p.precioVenta).toFixed(2)}</span>
                    {Number(p.precioCaja) > 0 && <span className="prod-caja">Caja Bs {Number(p.precioCaja).toFixed(2)}</span>}
                  </div>
                </div>
                <div className="prod-lado">
                  <span className={`stock-badge ${bajo ? "low-stock" : "normal-stock"}`}>{p.stockUnidades}</span>
                  <div className="action-buttons">
                    <button className="btn btn--fantasma btn--icono btn--chico" onClick={() => abrirEditar(p)} aria-label="Editar"><FiEdit2 /></button>
                    <button className="btn btn--peligro btn--icono btn--chico" onClick={() => eliminarProducto(p.id)} aria-label="Eliminar"><FiTrash2 /></button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <button type="button" className="fab solo-movil" onClick={() => setEscaner("nuevo")} aria-label="Nuevo producto"><FiPlus size={28} /></button>

      {escaner && <EscanerCodigo
          onDetect={alEscanear}
          onClose={() => setEscaner(null)}
          mensaje={escaner === "nuevo" ? "Escanea el código del producto nuevo" : ""}
          extra={escaner === "nuevo" ? { texto: "Sin código / escribirlo", accion: () => { setEscaner(null); abrirNuevo(); } } : null}
        />}

      {modalAbierto && (
        <div className="modal-overlay">
          <div className="modal-content glass-card large-modal">
            <div className="modal-titulo">
              <h3>{editandoId ? "Editar producto" : "Nuevo producto"}</h3>
              <button type="button" className="btn btn--fantasma btn--icono btn--chico" onClick={cerrarModal} aria-label="Cerrar"><FiX /></button>
            </div>

            <form onSubmit={handleSubmit} className="modal-form" onKeyDown={teclaFormulario}>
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
                  <label htmlFor="fotoInput" className="foto-label-box">
                    {fotoPreview ? (
                      <img src={fotoPreview} alt="Preview" className="foto-preview" />
                    ) : (
                      <div className="foto-empty">
                        <FiUploadCloud size={40} />
                        <span>Tomar o subir foto</span>
                      </div>
                    )}
                  </label>
                  <input id="fotoInput" type="file" accept="image/*" onChange={handleFileChange} style={{ display: "none" }} />
                  {fotoArchivo && (
                    <div className="foto-opciones">
                      <label className="foto-check">
                        <input type="checkbox" checked={sinFondo} onChange={(e) => setSinFondo(e.target.checked)} />
                        Quitar fondo (blanco o rojo liso)
                      </label>
                      {sinFondo && (
                        <label className="foto-tol">
                          Sensibilidad
                          <input type="range" min="10" max="120" value={tolerancia} onChange={(e) => setTolerancia(Number(e.target.value))} />
                        </label>
                      )}
                      {procesando && <span className="texto-tenue">Procesando…</span>}
                    </div>
                  )}
                </div>

                  <div className="input-group">
                    <label>Código de barras (unidad)</label>
                    <div className="campo-con-boton">
                      <input type="text" inputMode="numeric" name="codigoBarras" placeholder="Escanea o escribe el código"
                        value={form.codigoBarras} onChange={handleChange} onKeyDown={bloquearEnter} />
                      <button type="button" className="btn btn--activo btn--icono" onClick={() => setEscaner("unidad")} aria-label="Escanear con la cámara">
                        <MdQrCodeScanner size={22} />
                      </button>
                    </div>
                  </div>

                  </div>
                )}
                {paso === 2 && (
                  <div className="datos-section">
                  <div className="form-row">
                    <div className="input-group">
                      <label>Nombre del Producto</label>
                      <input type="text" name="nombre" placeholder="Ej. Ron Abuelo Añejo" value={form.nombre} onChange={handleChange} required />
                    </div>
                    <div className="input-group">
                      <label>Categoría</label>
                      <input type="text" name="categoria" list="lista-categorias" placeholder="Licores, Vinos, Cervezas..." value={form.categoria} onChange={handleChange} required />
                      <datalist id="lista-categorias">
                        {["Licores", "Vinos", "Cervezas", "Singani", "Whisky", "Ron", "Vodka", "Snacks", "Cigarros", "Otros"].map(c => <option key={c} value={c} />)}
                      </datalist>
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="input-group">
                      <label>Tamaño (ml, L...)</label>
                      <input type="text" name="presentacion" placeholder="Ej. 750ml, 1L, lata 355ml" value={form.presentacion} onChange={handleChange} required />
                    </div>
                    <div className="input-group">
                      <label>Stock actual (unidades)</label>
                      <input type="number" inputMode="numeric" name="stockUnidades" placeholder="0" value={form.stockUnidades} onChange={handleChange} required />
                    </div>
                  </div>

                  <div className="input-group">
                    <label>Avisar cuando queden (o menos)</label>
                    <input type="number" inputMode="numeric" name="stockMinimo" value={form.stockMinimo} onChange={handleChange} />
                  </div>

                  </div>
                )}
                {paso === 3 && (
                  <div className="datos-section">
                  <div className="box-resaltada">
                    <h4>Compra (mayorista)</h4>
                    <div className="form-row">
                      <div className="input-group">
                        <label>Costo de la caja (Bs)</label>
                        <input type="number" inputMode="decimal" step="0.01" name="costoPaquete" value={form.costoPaquete} onChange={handleChange} required />
                      </div>
                      <div className="input-group">
                        <label>Unidades por caja</label>
                        <input type="number" inputMode="numeric" name="unidadesPaquete" placeholder="Ej. 12" value={form.unidadesPaquete} onChange={handleChange} required />
                      </div>
                    </div>
                    <p className="texto-ayuda">Costo por unidad: <span className="highlight-text">Bs {form.costoUnitario}</span></p>
                  </div>

                  <div className="box-resaltada ganancia-box">
                    <h4>Precio de venta</h4>
                    <div className="form-row">
                      <div className="input-group">
                        <label>Margen (%)</label>
                        <input type="number" inputMode="decimal" step="0.01" name="margen" value={form.margen} onChange={handleChange} required />
                      </div>
                      <div className="input-group">
                        <label>Precio por unidad (Bs)</label>
                        <input type="number" inputMode="decimal" step="0.01" name="precioVenta" value={form.precioVenta} onChange={handleChange} className="price-input-highlight" required />
                      </div>
                    </div>
                  </div>

                  <div className="box-resaltada">
                    <h4>Venta por caja <small>(opcional)</small></h4>
                    <div className="form-row">
                      <div className="input-group">
                        <label>Precio por caja (Bs)</label>
                        <input type="number" inputMode="decimal" step="0.01" name="precioCaja" placeholder="Dejar vacío si no vende por caja" value={form.precioCaja} onChange={handleChange} />
                      </div>
                      <div className="input-group">
                        <label>Código de barras de la caja</label>
                        <div className="campo-con-boton">
                          <input type="text" inputMode="numeric" name="codigoCaja" placeholder="Opcional"
                            value={form.codigoCaja} onChange={handleChange} onKeyDown={bloquearEnter} />
                          <button type="button" className="btn btn--activo btn--icono" onClick={() => setEscaner("caja")} aria-label="Escanear código de caja">
                            <MdQrCodeScanner size={22} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                  </div>
                )}
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn--fantasma" onClick={paso === 1 ? cerrarModal : () => setPaso(paso - 1)} disabled={guardando}>
                  {paso === 1 ? "Cancelar" : <><FiChevronLeft /> Atrás</>}
                </button>
                {paso < 3 ? (
                  <button type="button" className="btn btn--primario" onClick={siguiente}>Siguiente <FiChevronRight /></button>
                ) : (
                  <button type="submit" className="btn btn--primario" disabled={guardando}>
                    {guardando ? "Guardando..." : <><FiCheck /> Guardar</>}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Inventario;
