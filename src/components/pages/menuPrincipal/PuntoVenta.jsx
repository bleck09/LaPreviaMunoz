import PantallaCarga from "../../utils/PantallaCarga";
import React, { useState, useEffect, useRef } from "react";
import { auth, db } from "../../../firebase";
import { collection, getDocs, getDoc, doc, writeBatch, increment, Timestamp } from "firebase/firestore";
import toast from "react-hot-toast";
import { FiSearch, FiShoppingCart, FiTrash2, FiPlus, FiMinus, FiCheckCircle, FiImage, FiCamera, FiCameraOff, FiX, FiMaximize2, FiChevronLeft, FiPrinter } from "react-icons/fi";
import { BsQrCode, BsCashStack } from "react-icons/bs";
import { MdQrCodeScanner } from "react-icons/md";
import { confirmar } from "../../utils/Confirmar";
import { useRefrescar } from "../../utils/useRefrescar";
import { imprimirRecibo } from "../../utils/recibo";
import EscanerCodigo from "../../utils/EscanerCodigo";
import { agruparProductos, coincideBusqueda, etiquetaVariante, llevaStock, presentacionesDe } from "../../utils/productos";
import "./PuntoVenta.css";

const PuntoVenta = () => {
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState(["Todas"]);
  const [categoriaActiva, setCategoriaActiva] = useState("Todas");
  const [busqueda, setBusqueda] = useState("");
  const [cargando, setCargando] = useState(true);
  const [vendedor, setVendedor] = useState("");
  const [rol, setRol] = useState("");
  const [noRegistrado, setNoRegistrado] = useState(""); // código leído que no existe: se pregunta una sola vez
  const noRegRef = useRef({ abierto: false, ultimo: "" });

  // Carrito: cada línea es un producto vendido por "unidad" o por "caja"
  const [carrito, setCarrito] = useState([]);
  const [metodoPago, setMetodoPago] = useState("Efectivo"); // Efectivo, QR, Mixto
  const [montoEfectivo, setMontoEfectivo] = useState("");
  const [montoQR, setMontoQR] = useState("");
  const [procesando, setProcesando] = useState(false);

  // Escáner y panel de cobro (en celular el cobro es una pantalla aparte)
  // La cámara va incrustada arriba y se recuerda si la dejaste abierta u oculta
  const [camara, setCamara] = useState(() => {
    const guardado = localStorage.getItem("pos_camara");
    return guardado === null ? window.innerWidth <= 900 : guardado === "1";
  });
  const [ultimoEscaneado, setUltimoEscaneado] = useState("");
  const [ultimoItem, setUltimoItem] = useState(null); // lo último que se escaneó: foto, nombre y presentación
  const [fotoGrande, setFotoGrande] = useState(null); // { foto, nombre, detalle }: para que el cliente confirme cuál es
  const [recibo, setRecibo] = useState(null); // comprobante de la última venta
  const [verCobro, setVerCobro] = useState(false); // hoja aparte para cobrar
  const [verCatalogo, setVerCatalogo] = useState(false); // en celular el catálogo es una hoja aparte
  const alternarCamara = () => {
    setUltimoEscaneado("");
    setUltimoItem(null);
    setCamara(v => { localStorage.setItem("pos_camara", v ? "0" : "1"); return !v; });
  };
  const inputBusqueda = useRef(null);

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
          setRol(perfil.exists() ? (perfil.data().rol || "").toLowerCase() : "");
        }
      } catch {
        toast.error("Error al cargar productos.");
      } finally {
        setCargando(false);
      }
    };
  useEffect(() => {
    cargar();
    // En computadora el cursor queda listo para un lector USB; en celular no se abre el teclado
    if (window.innerWidth > 900) inputBusqueda.current?.focus();
  }, []);
  useRefrescar(cargar);

  // ================= CARRITO =================
  const unidadesEnCarrito = (idProducto, lineas = carrito) =>
    lineas.filter(l => l.id === idProducto).reduce((acc, l) => acc + l.cantidad * l.factor, 0);

  // Se puede vender por cualquier presentación con precio (unidad, cajetilla, cartón, caja…).
  // Sin indicar cuál, se usa la más chica que tenga precio.
  const nivelDe = (producto, nombre) => {
    const pres = presentacionesDe(producto);
    return (nombre && pres.find(x => x.nombre === nombre)) || pres.find(x => Number(x.precio) > 0) || pres[0];
  };

  const agregar = (producto, nombreNivel) => {
    const nivel = nivelDe(producto, nombreNivel);
    const factor = Number(nivel.factor) || 1;
    const precio = Number(nivel.precio);
    const tipo = nivel.nombre;

    if (!(precio > 0)) {
      toast.error(`Este producto no tiene precio por ${tipo.toLowerCase()}.`, { id: "sin-precio-nivel" });
      return false;
    }
    if (llevaStock(producto) && unidadesEnCarrito(producto.id) + factor > Number(producto.stockUnidades)) {
      const hay = Number(producto.stockUnidades);
      toast.error(unidadesEnCarrito(producto.id) >= hay
        ? `Ya tienes en la orden todo el stock de ${producto.nombre} (${hay})`
        : `1 ${tipo.toLowerCase()} de ${producto.nombre} lleva ${factor} unidades y solo quedan ${hay - unidadesEnCarrito(producto.id)}.`, { id: `stock-${producto.id}` });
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
        presentacion: [producto.tamano, producto.presentacion].filter(Boolean).join(" · "),
        tipo,
        factor,
        precio,
        costoUnitario: Number(producto.costoUnitario) || 0,
        cantidad: 1
      }];
    });
    return true;
  };

  const modificarCantidad = (key, delta) => { // con 1 y "menos" se quita de la orden
    const linea = carrito.find(l => l.key === key);
    if (!linea) return;
    const producto = productos.find(p => p.id === linea.id);
    const nueva = linea.cantidad + delta;
    if (nueva < 1) { eliminarLinea(key); return; }
    if (delta > 0 && producto && llevaStock(producto) && unidadesEnCarrito(linea.id) + linea.factor > Number(producto.stockUnidades)) {
      toast.error(`Stock máximo de ${linea.nombre}`);
      return;
    }
    setCarrito(carrito.map(l => (l.key === key ? { ...l, cantidad: nueva } : l)));
  };

  const eliminarLinea = (key) => setCarrito(carrito.filter(l => l.key !== key));

  const pedirVaciar = async () => {
    if (await confirmar({ titulo: "¿Vaciar toda la orden?", mensaje: `Se quitarán los ${cantidadItems} productos de la orden. No se registra ninguna venta.`, textoOk: "Sí, vaciar", peligro: true })) vaciarCarrito();
  };
  const pedirQuitar = async (idProducto, nombre) => {
    if (await confirmar({ titulo: "¿Quitar de la orden?", mensaje: `Se quitará «${nombre}» con todas sus presentaciones.`, textoOk: "Sí, quitar", peligro: true })) {
      setCarrito(prev => prev.filter(l => l.id !== idProducto));
    }
  };

  const vaciarCarrito = () => {
    setCarrito([]);
    setVerCobro(false);
    setUltimoItem(null);
    setMontoEfectivo("");
    setMontoQR("");
    setMetodoPago("Efectivo");
  };

  // ================= ESCANEO =================
  // Devuelve true si el código corresponde a un producto (unidad o caja)
  const procesarCodigo = (codigo) => {
    let producto = null, nivel = null;
    for (const p of productos) {
      const x = presentacionesDe(p).find(n => n.codigo && n.codigo === codigo);
      if (x) { producto = p; nivel = x; break; }
    }
    const estado = noRegRef.current;
    if (estado.abierto) return false; // hay una pregunta abierta: se ignoran más lecturas
    if (!producto) {
      setUltimoEscaneado(`❌ ${codigo} no registrado`);
      if (estado.ultimo !== codigo) { // la misma etiqueta frente a la cámara no vuelve a preguntar
        estado.ultimo = codigo;
        estado.abierto = true;
        setNoRegistrado(codigo);
      }
      return false;
    }
    estado.ultimo = "";
    const ok = agregar(producto, nivel.nombre);
    setUltimoItem({ key: `${producto.id}:${nivel.nombre}`, nombre: [producto.marca, producto.nombre].filter(Boolean).join(" "), foto: producto.fotoUrl || "", nivel: nivel.nombre, ok });
    return ok;
  };

  const cerrarNoRegistrado = () => { noRegRef.current.abierto = false; setNoRegistrado(""); };
  const registrarProducto = () => {
    sessionStorage.setItem("producto_nuevo", noRegistrado);
    cerrarNoRegistrado();
    window.dispatchEvent(new CustomEvent("lpm-ir", { detail: "inventario" }));
  };

  // Lector USB/Bluetooth: escribe el código en el buscador y pulsa Enter
  const teclaBusqueda = (e) => {
    if (e.key !== "Enter") return;
    const codigo = busqueda.trim();
    if (!codigo) return;
    const existe = productos.some(p => presentacionesDe(p).some(x => x.codigo === codigo));
    if (existe) {
      procesarCodigo(codigo);
      setBusqueda("");
    }
  };

  // ================= TOTALES Y CAMBIO =================
  const totalVenta = carrito.reduce((acc, l) => acc + l.precio * l.cantidad, 0);
  const cantidadItems = carrito.reduce((acc, l) => acc + l.cantidad, 0);

  // Efectivo: todo en billetes. QR: se cobra exacto. Mixto: lo que se paga por QR se descuenta
  // y el efectivo recibido solo debe cubrir el resto; el cambio sale únicamente del efectivo.
  const num = (v) => parseFloat(v) || 0;
  const qrMixto = Math.min(num(montoQR), totalVenta);
  const efectivoDebido = metodoPago === "Efectivo" ? totalVenta : metodoPago === "Mixto" ? Math.max(0, totalVenta - qrMixto) : 0;
  const efectivoRecibido = num(montoEfectivo);
  const cambio = metodoPago === "QR" ? 0 : efectivoRecibido - efectivoDebido;
  const pagoValido = carrito.length > 0 && (metodoPago === "QR" || (efectivoRecibido >= efectivoDebido && (metodoPago !== "Mixto" || num(montoQR) > 0)));
  const usaEfectivo = metodoPago !== "QR";
  const cambiarMetodo = (m) => { setMetodoPago(m); setMontoEfectivo(""); setMontoQR(""); };
  const BILLETES = [10, 20, 50, 100, 200];

  // ================= CONFIRMAR VENTA =================
  const confirmarVenta = async () => {
    if (!pagoValido) {
      toast.error("El pago no cubre el total de la venta.");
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
        montoEfectivo: usaEfectivo ? efectivoRecibido : 0, // lo que entregó el cliente en billetes
        montoQR: metodoPago === "QR" ? totalVenta : metodoPago === "Mixto" ? qrMixto : 0,
        cambioEntregado: usaEfectivo && cambio > 0 ? cambio : 0,
        vendedor: vendedor || auth.currentUser?.email || "Vendedor",
        vendedorUid: auth.currentUser?.uid || ""
      });

      // Descuento de stock atómico: se resta del valor actual en el servidor
      const porProducto = {};
      carrito.forEach(l => { porProducto[l.id] = (porProducto[l.id] || 0) + l.cantidad * l.factor; });
      Object.entries(porProducto).forEach(([id, unidades]) => {
        const prod = productos.find(p => p.id === id);
        if (prod && !llevaStock(prod)) return; // productos sin control de stock no descuentan
        batch.update(doc(db, "inventario", id), { stockUnidades: increment(-unidades) });
      });

      await batch.commit();
      setRecibo({
        numero: ventaRef.id.slice(-6).toUpperCase(),
        fecha: new Date(),
        items: carrito.map(l => ({ nombre: l.nombre, presentacion: l.presentacion, tipo: l.tipo, cantidad: l.cantidad, precio: l.precio })),
        total: totalVenta,
        metodo: metodoPago,
        efectivo: usaEfectivo ? efectivoRecibido : 0,
        qr: metodoPago === "QR" ? totalVenta : metodoPago === "Mixto" ? qrMixto : 0,
        cambio: usaEfectivo && cambio > 0 ? cambio : 0,
        vendedor: vendedor || auth.currentUser?.email || "Vendedor"
      });

      setProductos(productos.map(p => (
        porProducto[p.id] && llevaStock(p) ? { ...p, stockUnidades: Number(p.stockUnidades) - porProducto[p.id] } : p
      )));
      vaciarCarrito();
    } catch (error) {
      console.error(error);
      toast.error("Error al registrar la venta. No se descontó nada.");
    } finally {
      setProcesando(false);
    }
  };

  // La orden se muestra por producto: una tarjeta con una fila por presentación (cajetilla, unidad…)
  const ordenPorProducto = [];
  carrito.forEach(l => {
    let g = ordenPorProducto.find(x => x.lineas[0].id === l.id);
    if (!g) { g = { prod: productos.find(p => p.id === l.id), lineas: [] }; ordenPorProducto.push(g); }
    g.lineas.push(l);
  });
  ordenPorProducto.forEach(g => g.lineas.sort((a, b) => b.factor - a.factor));

  // ================= FILTRO =================
  const productosFiltrados = productos.filter(p =>
    coincideBusqueda(p, busqueda) && (categoriaActiva === "Todas" || p.categoria === categoriaActiva));
  const grupos = agruparProductos(productosFiltrados);

  // Tarjeta del catálogo: nombre, foto con stock y un botón por presentación con su precio
  const tarjetaProducto = (p, etiqueta) => {
    const lleva = llevaStock(p);
    const quedan = Number(p.stockUnidades) - unidadesEnCarrito(p.id);
    const est = !lleva ? "libre" : Number(p.stockUnidades) <= 0 ? "agotado" : Number(p.stockUnidades) <= Number(p.stockMinimo ?? 5) ? "bajo" : "ok";
    const precios = presentacionesDe(p).filter(x => Number(x.precio) > 0);
    const nombre = etiqueta || [p.marca, p.nombre].filter(Boolean).join(" ");
    return (
      <div key={p.id} className={`vc-card ${est === "agotado" ? "vc-agotado" : ""}`}>
        <b className="vc-nombre" title={nombre}>{nombre}</b>
        <div className="vc-foto">
          {p.fotoUrl ? <img src={p.fotoUrl} alt="" /> : <FiImage />}
          {lleva && <span className={`vc-stock vc-stock--${est}`}>{est === "agotado" ? "Agotado" : `Stock ${p.stockUnidades}`}</span>}
          {p.fotoUrl && <button type="button" className="vc-lupa" aria-label="Ver foto grande" onClick={() => setFotoGrande({ foto: p.fotoUrl, nombre, detalle: [p.tamano, p.presentacion].filter(Boolean).join(" · ") })}><FiMaximize2 /></button>}
        </div>
        <div className="vc-precios">
          {precios.length === 0 && <small className="vc-sin">Sin precio</small>}
          {precios.map(x => (
            <button key={x.nombre} type="button" className="vc-precio" disabled={lleva && quedan < (Number(x.factor) || 1)} onClick={() => agregar(p, x.nombre)}>
              <span>{x.nombre}</span><b>Bs {Number(x.precio).toFixed(2)}</b>
            </button>
          ))}
        </div>
      </div>
    );
  };

  // Una venta se lee como una tabla de cuatro cuadros: cantidad, tipo, precio de cada uno y subtotal
  const lineaDetalle = (key, nombre, presentacion, tipo, cantidad, precio) => (
    <div key={key} className="det-linea">
      <div className="det-nombre">{nombre}{presentacion && <small> {presentacion}</small>}</div>
      <div className="det-cuadros">
        <div><small>Cantidad</small><b>{cantidad}</b></div>
        <div><small>Tipo</small><b className="det-tipo">{tipo}</b></div>
        <div><small>Precio c/u</small><b>Bs {precio.toFixed(2)}</b></div>
        <div className="det-sub"><small>Subtotal</small><b>Bs {(precio * cantidad).toFixed(2)}</b></div>
      </div>
    </div>
  );

  return (
    <div className="pos-container">
      {/* ============ CATÁLOGO ============ */}
      <div className={`pos-catalog ${verCatalogo ? "abierto" : ""}`}>
        <div className="catalog-header">
          <div className="catalog-titulo">
            <button type="button" className="btn btn--fantasma btn--icono solo-movil" onClick={() => setVerCatalogo(false)} aria-label="Volver a la orden"><FiChevronLeft size={22} /></button>
            <h2>Vender</h2>
            <button className="btn btn--primario btn--chico solo-movil" onClick={() => setVerCatalogo(false)}>
              <FiCheckCircle /> Listo ({cantidadItems})
            </button>
          </div>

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
            <button className={`btn btn--icono ${camara ? "btn--activo" : "btn--fantasma"}`} onClick={() => { alternarCamara(); setVerCatalogo(false); }} aria-label="Cámara">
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
            <div className="loading-text"><PantallaCarga enLinea /></div>
          ) : productosFiltrados.length === 0 ? (
            <p className="loading-text">{productos.length === 0 ? "Aún no hay productos registrados." : "No se encontraron productos."}</p>
          ) : (
            grupos.flatMap(g => g.items.map(p => tarjetaProducto(p, g.items.length > 1 ? `${g.marca ? `${g.marca} ` : ""}${g.nombre} ${etiquetaVariante(p)}` : null)))
          )}
        </div>
      </div>

      {/* ============ TICKET Y COBRO ============ */}
      <div className="pos-checkout glass-card">
        <div className="checkout-header">
          <h3><FiShoppingCart /> Orden {cantidadItems > 0 && <span className="insignia">{cantidadItems}</span>}</h3>
          <div className="checkout-header-acciones">
            <button className={`btn btn--icono ${camara ? "btn--activo" : "btn--fantasma"}`} onClick={alternarCamara} aria-label={camara ? "Ocultar cámara" : "Abrir cámara"} title={camara ? "Ocultar cámara" : "Abrir cámara"}>
              {camara ? <FiCameraOff /> : <FiCamera />}
            </button>
            <button className="btn btn--fantasma btn--icono solo-movil" onClick={() => setVerCatalogo(true)} aria-label="Buscar producto"><FiSearch /></button>
            <button className="btn btn--peligro btn--icono" onClick={pedirVaciar} disabled={carrito.length === 0} aria-label="Vaciar orden" title="Vaciar orden"><FiTrash2 /></button>
          </div>
        </div>

        {camara && (
          <EscanerCodigo
            enLinea
            continuo
            mensaje={ultimoEscaneado || "Apunta al código de barras de cada producto"}
            pie={ultimoItem && (
              <div className={`pie-contenido ${ultimoItem.ok ? "" : "mal"}`} style={{ display: "contents" }}>
                {ultimoItem.foto ? <img src={ultimoItem.foto} alt="" /> : <span className="pie-sin-foto" />}
                <div className="pie-texto">
                  <b>{ultimoItem.nombre}</b>
                  <small>{ultimoItem.ok ? `${ultimoItem.nivel} · en la orden: ${carrito.find(l => l.key === ultimoItem.key)?.cantidad ?? 0}` : "No hay más stock"}</small>
                </div>
              </div>
            )}
            onDetect={procesarCodigo}
            onClose={alternarCamara}
          />
        )}

        <div className="cart-list">
          {carrito.length === 0 ? (
            <>
              <div className="empty-cart-msg solo-pc">Escanea o toca un producto para empezar</div>
              <div className="vacio-acciones solo-movil">
                <h4>¿Qué vas a vender?</h4>
                {!camara && (
                  <button type="button" className="vacio-btn vacio-btn--principal" onClick={alternarCamara}>
                    <MdQrCodeScanner size={34} />
                    <span><b>Escanear código</b><small>Abre la cámara y apunta al código de barras</small></span>
                  </button>
                )}
                <button type="button" className="vacio-btn" onClick={() => setVerCatalogo(true)}>
                  <FiSearch size={30} />
                  <span><b>Buscar producto</b><small>Escribe el nombre o elige por la foto</small></span>
                </button>
                {camara && <p className="vacio-nota">La cámara está encendida: apunta al código del producto.</p>}
              </div>
            </>
          ) : (
            ordenPorProducto.map(({ prod, lineas }) => {
              const foto = prod?.fotoUrl;
              const nombre = lineas[0].nombre;
              const detalle = lineas[0].presentacion;
              const usados = lineas.map(l => l.tipo);
              const faltan = prod ? presentacionesDe(prod).filter(x => Number(x.precio) > 0 && !usados.includes(x.nombre)) : [];
              const subtotal = lineas.reduce((a, l) => a + l.precio * l.cantidad, 0);
              const quedan = prod ? Number(prod.stockUnidades) - unidadesEnCarrito(prod.id) : 0; // unidades que aún se pueden agregar
              return (
                <div key={lineas[0].id} className="cart-prod">
                  <div className="cart-prod-cab">
                    <b title={nombre}>{nombre}{detalle && <small> {detalle}</small>}</b>
                    <button className="btn-remove" onClick={() => pedirQuitar(lineas[0].id, nombre)} aria-label="Quitar producto"><FiTrash2 /></button>
                  </div>
                  <button type="button" className="cart-prod-foto" onClick={() => foto && setFotoGrande({ foto, nombre, detalle })} aria-label="Ver foto grande">
                    {foto ? <><img src={foto} alt={nombre} /><span className="lupa"><FiMaximize2 /></span></> : <FiImage />}
                    {llevaStock(prod) && <span className={`cp-stock ${quedan <= 0 ? "agotado" : quedan <= Number(prod.stockMinimo ?? 5) ? "poco" : ""}`}>{quedan <= 0 ? "Sin más stock" : `Quedan ${quedan}`}</span>}
                  </button>
                  {lineas.map(l => (
                    <div key={l.key} className="cart-nivel">
                      <div className="cart-nivel-info">
                        <span>{l.tipo}</span>
                        <small>Bs {l.precio.toFixed(2)}{l.factor > 1 && ` · ${l.factor}u`}</small>
                      </div>
                      <div className="item-controls">
                        <button onClick={() => modificarCantidad(l.key, -1)} aria-label={`Menos ${l.tipo}`}><FiMinus /></button>
                        <span>{l.cantidad}</span>
                        <button onClick={() => modificarCantidad(l.key, 1)} disabled={llevaStock(prod) && quedan < l.factor} aria-label={`Más ${l.tipo}`}><FiPlus /></button>
                      </div>
                    </div>
                  ))}
                  {faltan.length > 0 && (
                    <div className="nivel-chips">
                      {faltan.map(x => (
                        <button key={x.nombre} type="button" className="chip" disabled={llevaStock(prod) && quedan < (Number(x.factor) || 1)} onClick={() => agregar(prod, x.nombre)}>
                          <FiPlus /> {x.nombre}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="cart-prod-total">Bs {subtotal.toFixed(2)}</div>
                </div>
              );
            })
          )}
          {carrito.length > 0 && (
            <div className="agregar-fila solo-movil">
              {!camara && <button type="button" className="chip" onClick={alternarCamara}><MdQrCodeScanner /> Escanear</button>}
              <button type="button" className="chip" onClick={() => setVerCatalogo(true)}><FiSearch /> Buscar otro producto</button>
            </div>
          )}
        </div>

        <div className="barra-cobro">
          <div className="barra-total">
            <small>Total a cobrar</small>
            <strong>Bs {totalVenta.toFixed(2)}</strong>
          </div>
          <button className="btn-checkout" disabled={carrito.length === 0} onClick={() => setVerCobro(true)}>
            <FiCheckCircle size={20} /> COBRAR
          </button>
        </div>
      </div>

      {verCobro && (
        <div className="cobro-fondo" onClick={() => !procesando && setVerCobro(false)}>
          <div className="cobro-hoja" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Cobrar">
            <div className="cobro-cab">
              <h3>Cobrar</h3>
              <button type="button" className="btn btn--fantasma btn--icono" onClick={() => setVerCobro(false)} aria-label="Cerrar"><FiX /></button>
            </div>
            <div className="cobro-lista" aria-label="Detalle de la venta">
              {carrito.map(l => lineaDetalle(l.key, l.nombre, l.presentacion, l.tipo, l.cantidad, l.precio))}
            </div>
            <div className="cobro-total">
              <span>{cantidadItems} {cantidadItems === 1 ? "producto" : "productos"} · total a cobrar</span>
              <strong>Bs {totalVenta.toFixed(2)}</strong>
            </div>
          <div className="payment-methods">
            <button className={`pay-btn ${metodoPago === "Efectivo" ? "active" : ""}`} onClick={() => cambiarMetodo("Efectivo")} aria-label="Efectivo" title="Efectivo">
              <BsCashStack /> <span className="solo-pc">Efectivo</span>
            </button>
            <button className={`pay-btn ${metodoPago === "QR" ? "active" : ""}`} onClick={() => cambiarMetodo("QR")} aria-label="QR" title="QR">
              <BsQrCode /> <span className="solo-pc">QR</span>
            </button>
            <button className={`pay-btn ${metodoPago === "Mixto" ? "active" : ""}`} onClick={() => cambiarMetodo("Mixto")} aria-label="Mixto" title="Mixto">
              <BsCashStack /> <span className="mas">+</span> <BsQrCode /> <span className="solo-pc">Mixto</span>
            </button>
          </div>

          {metodoPago === "Mixto" && (
            <div className="campo">
              <label>Paga por QR (Bs)</label>
              <input className="input" type="number" inputMode="decimal" value={montoQR} onChange={(e) => setMontoQR(e.target.value)} placeholder="0.00" min="0" />
            </div>
          )}

          {usaEfectivo && (
            <div className="campo">
              <label>
                {metodoPago === "Mixto" ? `Efectivo recibido (debe cubrir Bs ${efectivoDebido.toFixed(2)})` : "Efectivo recibido (Bs)"}
              </label>
              <input className="input" type="number" inputMode="decimal" value={montoEfectivo} onChange={(e) => setMontoEfectivo(e.target.value)} placeholder="0.00" min="0" />
              <div className="billetes">
                <button type="button" className="chip" onClick={() => setMontoEfectivo(efectivoDebido.toFixed(2))}>Exacto</button>
                {BILLETES.map(b => (
                  <button key={b} type="button" className="chip" onClick={() => setMontoEfectivo(String(b))}>{b}</button>
                ))}
              </div>
            </div>
          )}

          {metodoPago === "QR" && <p className="texto-tenue qr-nota">El cliente paga Bs {totalVenta.toFixed(2)} por QR. Confirma cuando veas el pago.</p>}

          {usaEfectivo && (
            <div className={`change-row ${cambio < 0 ? "debt" : "ok"}`}>
              <span>{cambio < 0 ? "FALTA:" : "CAMBIO:"}</span>
              <span className="change-amount">Bs {Math.abs(cambio).toFixed(2)}</span>
            </div>
          )}

          <button className="btn-checkout" disabled={!pagoValido || procesando} onClick={confirmarVenta}>
            {procesando ? "Procesando..." : <><FiCheckCircle size={20} /> CONFIRMAR VENTA</>}
          </button>
          </div>
        </div>
      )}

      {recibo && (
        <div className="cobro-fondo" role="dialog" aria-label="Venta registrada">
          <div className="cobro-hoja">
            <div className="recibo-ok"><FiCheckCircle size={34} /><h3>Venta registrada</h3><small>Comprobante {recibo.numero}</small></div>
            <div className="cobro-lista recibo-lista">
              {recibo.items.map((i, k) => lineaDetalle(k, i.nombre, i.presentacion, i.tipo, i.cantidad, i.precio))}
            </div>
            <div className="recibo-totales">
              <div><span>Total</span><b>Bs {recibo.total.toFixed(2)}</b></div>
              <div><span>Pago</span><b>{recibo.metodo}</b></div>
              {recibo.cambio > 0 && <div><span>Cambio</span><b>Bs {recibo.cambio.toFixed(2)}</b></div>}
            </div>
            <button type="button" className="btn btn--fantasma btn--bloque" onClick={() => imprimirRecibo(recibo)}><FiPrinter /> Imprimir / guardar PDF</button>
            <button type="button" className="btn-checkout" onClick={() => setRecibo(null)}>NUEVA VENTA</button>
          </div>
        </div>
      )}

      {fotoGrande && (
        <div className="foto-grande-fondo" onClick={() => setFotoGrande(null)} role="dialog" aria-label="Foto del producto">
          <button type="button" className="btn btn--fantasma btn--icono foto-grande-cerrar" onClick={() => setFotoGrande(null)} aria-label="Cerrar"><FiX /></button>
          <img src={fotoGrande.foto} alt={fotoGrande.nombre} onClick={(e) => e.stopPropagation()} />
          <div className="foto-grande-pie"><b>{fotoGrande.nombre}</b>{fotoGrande.detalle && <small>{fotoGrande.detalle}</small>}</div>
        </div>
      )}

      {noRegistrado && (
        <div className="cat-fondo" onClick={cerrarNoRegistrado}>
          <div className="cat-hoja" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Producto no registrado">
            <h3 className="nr-titulo">Producto no registrado</h3>
            <p className="texto-tenue">El código <strong className="nr-codigo">{noRegistrado}</strong> no está en el inventario.</p>
            {["ti", "administrador"].includes(rol) ? (
              <div className="nr-acciones">
                <button className="btn btn--fantasma" onClick={cerrarNoRegistrado}>Ahora no</button>
                <button className="btn btn--primario" onClick={registrarProducto}><FiPlus /> Agregar producto</button>
              </div>
            ) : (
              <>
                <p className="texto-tenue">Avisa a la administradora para que lo registre.</p>
                <button className="btn btn--primario btn--bloque" onClick={cerrarNoRegistrado}>Entendido</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default PuntoVenta;
