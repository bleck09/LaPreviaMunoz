import React, { useState, useEffect, useRef } from "react";
import { auth, db } from "../../../firebase";
import { collection, getDocs, getDoc, doc, writeBatch, increment, Timestamp } from "firebase/firestore";
import toast from "react-hot-toast";
import { FiSearch, FiShoppingCart, FiTrash2, FiPlus, FiMinus, FiCheckCircle, FiX, FiImage } from "react-icons/fi";
import { BsQrCode, BsCashStack } from "react-icons/bs";
import { MdQrCodeScanner } from "react-icons/md";
import EscanerCodigo from "../../utils/EscanerCodigo";
import "./PuntoVenta.css";

const PuntoVenta = () => {
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState(["Todas"]);
  const [categoriaActiva, setCategoriaActiva] = useState("Todas");
  const [busqueda, setBusqueda] = useState("");
  const [cargando, setCargando] = useState(true);
  const [vendedor, setVendedor] = useState("");

  // Carrito: cada línea es un producto vendido por "unidad" o por "caja"
  const [carrito, setCarrito] = useState([]);
  const [metodoPago, setMetodoPago] = useState("Efectivo"); // Efectivo, QR, Mixto
  const [montoEfectivo, setMontoEfectivo] = useState("");
  const [montoQR, setMontoQR] = useState("");
  const [procesando, setProcesando] = useState(false);

  // Escáner y panel de cobro (en celular el cobro es una pantalla aparte)
  const [escaneando, setEscaneando] = useState(false);
  const [ultimoEscaneado, setUltimoEscaneado] = useState("");
  const [verCobro, setVerCobro] = useState(false);
  const inputBusqueda = useRef(null);

  useEffect(() => {
    const cargar = async () => {
      try {
        const snap = await getDocs(collection(db, "inventario"));
        const lista = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        lista.sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""));
        setProductos(lista);
        setCategorias(["Todas", ...new Set(lista.map(p => p.categoria).filter(Boolean))]);

        const uid = auth.currentUser?.uid;
        if (uid) {
          const perfil = await getDoc(doc(db, "usuario", uid));
          setVendedor(perfil.exists() ? perfil.data().nombre || "" : "");
        }
      } catch {
        toast.error("Error al cargar productos.");
      } finally {
        setCargando(false);
      }
    };
    cargar();
    // En computadora el cursor queda listo para un lector USB; en celular no se abre el teclado
    if (window.innerWidth > 900) inputBusqueda.current?.focus();
  }, []);

  // ================= CARRITO =================
  const unidadesEnCarrito = (idProducto, lineas = carrito) =>
    lineas.filter(l => l.id === idProducto).reduce((acc, l) => acc + l.cantidad * l.factor, 0);

  const agregar = (producto, tipo = "unidad") => {
    const esCaja = tipo === "caja";
    const factor = esCaja ? Number(producto.unidadesPaquete) || 1 : 1;
    const precio = esCaja ? Number(producto.precioCaja) : Number(producto.precioVenta);

    if (esCaja && !(precio > 0)) {
      toast.error("Este producto no tiene precio por caja.");
      return false;
    }
    if (unidadesEnCarrito(producto.id) + factor > Number(producto.stockUnidades)) {
      toast.error(`Sin stock suficiente de ${producto.nombre}`);
      return false;
    }

    const key = `${producto.id}:${tipo}`;
    setCarrito(prev => {
      if (prev.some(l => l.key === key)) {
        return prev.map(l => (l.key === key ? { ...l, cantidad: l.cantidad + 1 } : l));
      }
      return [...prev, {
        key,
        id: producto.id,
        nombre: producto.nombre,
        presentacion: producto.presentacion || "",
        tipo,
        factor,
        precio,
        costoUnitario: Number(producto.costoUnitario) || 0,
        cantidad: 1
      }];
    });
    return true;
  };

  const modificarCantidad = (key, delta) => {
    const linea = carrito.find(l => l.key === key);
    if (!linea) return;
    const producto = productos.find(p => p.id === linea.id);
    const nueva = linea.cantidad + delta;
    if (nueva < 1) return;
    if (delta > 0 && producto && unidadesEnCarrito(linea.id) + linea.factor > Number(producto.stockUnidades)) {
      toast.error(`Stock máximo de ${linea.nombre}`);
      return;
    }
    setCarrito(carrito.map(l => (l.key === key ? { ...l, cantidad: nueva } : l)));
  };

  const eliminarLinea = (key) => setCarrito(carrito.filter(l => l.key !== key));

  const vaciarCarrito = () => {
    setCarrito([]);
    setMontoEfectivo("");
    setMontoQR("");
    setMetodoPago("Efectivo");
  };

  // ================= ESCANEO =================
  // Devuelve true si el código corresponde a un producto (unidad o caja)
  const procesarCodigo = (codigo) => {
    const porUnidad = productos.find(p => p.codigoBarras && p.codigoBarras === codigo);
    const porCaja = porUnidad ? null : productos.find(p => p.codigoCaja && p.codigoCaja === codigo);
    const producto = porUnidad || porCaja;
    if (!producto) {
      toast.error(`Código ${codigo} no registrado`);
      setUltimoEscaneado(`❌ ${codigo} no registrado`);
      return false;
    }
    const ok = agregar(producto, porCaja ? "caja" : "unidad");
    setUltimoEscaneado(ok ? `✅ ${producto.nombre}${porCaja ? " (caja)" : ""}` : `⚠️ ${producto.nombre}: sin stock`);
    return ok;
  };

  // Lector USB/Bluetooth: escribe el código en el buscador y pulsa Enter
  const teclaBusqueda = (e) => {
    if (e.key !== "Enter") return;
    const codigo = busqueda.trim();
    if (!codigo) return;
    const existe = productos.some(p => p.codigoBarras === codigo || p.codigoCaja === codigo);
    if (existe) {
      procesarCodigo(codigo);
      setBusqueda("");
    }
  };

  // ================= TOTALES Y CAMBIO =================
  const totalVenta = carrito.reduce((acc, l) => acc + l.precio * l.cantidad, 0);
  const cantidadItems = carrito.reduce((acc, l) => acc + l.cantidad, 0);

  let cambio = 0;
  let totalPagado = 0;
  if (metodoPago === "Efectivo") {
    totalPagado = parseFloat(montoEfectivo) || 0;
    cambio = totalPagado - totalVenta;
  } else if (metodoPago === "QR") {
    totalPagado = totalVenta;
  } else {
    totalPagado = (parseFloat(montoEfectivo) || 0) + (parseFloat(montoQR) || 0);
    cambio = totalPagado - totalVenta;
  }
  const pagoValido = totalPagado >= totalVenta && carrito.length > 0;

  // ================= CONFIRMAR VENTA =================
  const confirmarVenta = async () => {
    if (!pagoValido) {
      toast.error("El monto ingresado no cubre el total de la venta.");
      return;
    }
    setProcesando(true);
    try {
      const costoTotal = carrito.reduce((acc, l) => acc + l.costoUnitario * l.factor * l.cantidad, 0);
      const batch = writeBatch(db);
      const ventaRef = doc(collection(db, "ventas"));

      batch.set(ventaRef, {
        fecha: Timestamp.now(),
        articulos: carrito.map(l => ({
          id: l.id,
          nombre: l.nombre,
          presentacion: l.presentacion,
          tipo: l.tipo, // "unidad" | "caja"
          cantidad: l.cantidad,
          unidadesPorVenta: l.factor,
          precioUnitario: l.precio,
          costoUnitario: l.costoUnitario,
          subtotal: l.precio * l.cantidad
        })),
        total: totalVenta,
        costoTotal,
        ganancia: totalVenta - costoTotal,
        metodoPago,
        montoEfectivo: metodoPago === "QR" ? 0 : parseFloat(montoEfectivo) || 0,
        montoQR: metodoPago === "Efectivo" ? 0 : (metodoPago === "QR" ? totalVenta : parseFloat(montoQR) || 0),
        cambioEntregado: cambio > 0 ? cambio : 0,
        vendedor: vendedor || auth.currentUser?.email || "Vendedor",
        vendedorUid: auth.currentUser?.uid || ""
      });

      // Descuento de stock atómico: se resta del valor actual en el servidor
      const porProducto = {};
      carrito.forEach(l => { porProducto[l.id] = (porProducto[l.id] || 0) + l.cantidad * l.factor; });
      Object.entries(porProducto).forEach(([id, unidades]) => {
        batch.update(doc(db, "inventario", id), { stockUnidades: increment(-unidades) });
      });

      await batch.commit();
      toast.success("Venta registrada 🥃");

      setProductos(productos.map(p => (
        porProducto[p.id] ? { ...p, stockUnidades: Number(p.stockUnidades) - porProducto[p.id] } : p
      )));
      vaciarCarrito();
      setVerCobro(false);
    } catch (error) {
      console.error(error);
      toast.error("Error al registrar la venta. No se descontó nada.");
    } finally {
      setProcesando(false);
    }
  };

  // ================= FILTRO =================
  const q = busqueda.trim().toLowerCase();
  const productosFiltrados = productos.filter(p => {
    const coincide = !q || (p.nombre || "").toLowerCase().includes(q) ||
      (p.codigoBarras || "").includes(q) || (p.codigoCaja || "").includes(q);
    return coincide && (categoriaActiva === "Todas" || p.categoria === categoriaActiva);
  });

  return (
    <div className="pos-container">
      {/* ============ CATÁLOGO ============ */}
      <div className="pos-catalog">
        <div className="catalog-header">
          <h2>Vender</h2>

          <div className="pos-buscar">
            <div className="buscador">
              <FiSearch className="search-icon" />
              <input
                ref={inputBusqueda}
                type="text"
                placeholder="Buscar o escanear código..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                onKeyDown={teclaBusqueda}
              />
            </div>
            <button className="btn btn--activo btn--icono" onClick={() => { setUltimoEscaneado(""); setEscaneando(true); }} aria-label="Escanear con la cámara">
              <MdQrCodeScanner size={26} />
            </button>
          </div>

          <div className="category-filters">
            {categorias.map(cat => (
              <button key={cat} className={`filter-btn ${categoriaActiva === cat ? "active" : ""}`} onClick={() => setCategoriaActiva(cat)}>
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="products-grid">
          {cargando ? (
            <p className="loading-text">Cargando productos...</p>
          ) : productosFiltrados.length === 0 ? (
            <p className="loading-text">{productos.length === 0 ? "Aún no hay productos registrados." : "No se encontraron productos."}</p>
          ) : (
            productosFiltrados.map(p => {
              const sinStock = Number(p.stockUnidades) <= 0;
              return (
                <div key={p.id} className={`product-card ${sinStock ? "out-of-stock" : ""}`} onClick={() => agregar(p)}>
                  <div className="card-img-container">
                    {p.fotoUrl ? <img src={p.fotoUrl} alt={p.nombre} className="product-image" /> : <div className="no-image-placeholder"><FiImage size={28} /></div>}
                    <span className="stock-indicator">Stock: {p.stockUnidades}</span>
                  </div>
                  <div className="card-info">
                    <h4>{p.nombre}</h4>
                    <p className="card-detail">{p.presentacion}</p>
                    <div className="card-fila-precio">
                      <span className="card-price">Bs {Number(p.precioVenta).toFixed(2)}</span>
                      {Number(p.precioCaja) > 0 && (
                        <button className="btn btn--amarillo btn--chico" onClick={(e) => { e.stopPropagation(); agregar(p, "caja"); }}>
                          Caja
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ============ BARRA INFERIOR (solo celular) ============ */}
      {carrito.length > 0 && !verCobro && (
        <button className="pos-barra" onClick={() => setVerCobro(true)}>
          <span><FiShoppingCart /> {cantidadItems} {cantidadItems === 1 ? "producto" : "productos"}</span>
          <strong>Cobrar Bs {totalVenta.toFixed(2)}</strong>
        </button>
      )}

      {/* ============ TICKET Y COBRO ============ */}
      <div className={`pos-checkout glass-card ${verCobro ? "abierto" : ""}`}>
        <div className="checkout-header">
          <h3><FiShoppingCart /> Orden actual</h3>
          <div className="checkout-header-acciones">
            <button className="btn-clear" onClick={vaciarCarrito} disabled={carrito.length === 0}>Vaciar</button>
            <button className="btn-cerrar-cobro" onClick={() => setVerCobro(false)} aria-label="Volver"><FiX size={22} /></button>
          </div>
        </div>

        <div className="cart-list">
          {carrito.length === 0 ? (
            <div className="empty-cart-msg">Escanea o toca un producto para empezar</div>
          ) : (
            carrito.map(l => (
              <div key={l.key} className="cart-item">
                <div className="item-details">
                  <h5>{l.nombre}{l.tipo === "caja" && <span className="tag-caja">CAJA ×{l.factor}</span>}</h5>
                  <p>Bs {l.precio.toFixed(2)} x {l.cantidad}</p>
                </div>
                <div className="item-controls">
                  <button onClick={() => modificarCantidad(l.key, -1)} aria-label="Menos"><FiMinus /></button>
                  <span>{l.cantidad}</span>
                  <button onClick={() => modificarCantidad(l.key, 1)} aria-label="Más"><FiPlus /></button>
                </div>
                <div className="item-subtotal">Bs {(l.precio * l.cantidad).toFixed(2)}</div>
                <button className="btn-remove" onClick={() => eliminarLinea(l.key)} aria-label="Quitar"><FiTrash2 /></button>
              </div>
            ))
          )}
        </div>

        <div className="checkout-summary">
          <div className="total-row">
            <span>TOTAL A COBRAR</span>
            <span className="total-amount">Bs {totalVenta.toFixed(2)}</span>
          </div>

          <div className="payment-methods">
            <button className={`pay-btn ${metodoPago === "Efectivo" ? "active" : ""}`} onClick={() => setMetodoPago("Efectivo")}>
              <BsCashStack /> Efectivo
            </button>
            <button className={`pay-btn ${metodoPago === "QR" ? "active" : ""}`} onClick={() => setMetodoPago("QR")}>
              <BsQrCode /> QR
            </button>
            <button className={`pay-btn ${metodoPago === "Mixto" ? "active" : ""}`} onClick={() => setMetodoPago("Mixto")}>
              Mixto
            </button>
          </div>

          <div className="payment-inputs">
            {(metodoPago === "Efectivo" || metodoPago === "Mixto") && (
              <div className="input-group">
                <label>Efectivo recibido (Bs)</label>
                <div className="campo-con-boton">
                  <input type="number" inputMode="decimal" value={montoEfectivo} onChange={(e) => setMontoEfectivo(e.target.value)} placeholder="0.00" min="0" />
                  {metodoPago === "Efectivo" && (
                    <button type="button" className="btn btn--fantasma btn--chico" onClick={() => setMontoEfectivo(totalVenta.toFixed(2))}>Exacto</button>
                  )}
                </div>
              </div>
            )}
            {metodoPago === "Mixto" && (
              <div className="input-group">
                <label>Pago por QR (Bs)</label>
                <input type="number" inputMode="decimal" value={montoQR} onChange={(e) => setMontoQR(e.target.value)} placeholder="0.00" min="0" />
              </div>
            )}
          </div>

          {(metodoPago === "Efectivo" || metodoPago === "Mixto") && (
            <div className={`change-row ${cambio < 0 ? "debt" : "ok"}`}>
              <span>CAMBIO A DEVOLVER:</span>
              <span className="change-amount">{cambio < 0 ? "Falta dinero" : `Bs ${cambio.toFixed(2)}`}</span>
            </div>
          )}

          <button className="btn-checkout" disabled={!pagoValido || procesando} onClick={confirmarVenta}>
            {procesando ? "Procesando..." : <><FiCheckCircle size={20} /> CONFIRMAR VENTA</>}
          </button>
        </div>
      </div>

      {escaneando && (
        <EscanerCodigo
          continuo
          mensaje={ultimoEscaneado || "Escanea los productos uno por uno"}
          onDetect={procesarCodigo}
          onClose={() => setEscaneando(false)}
        />
      )}
    </div>
  );
};

export default PuntoVenta;
