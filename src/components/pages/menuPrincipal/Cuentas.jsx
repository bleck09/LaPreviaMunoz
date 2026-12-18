import PantallaCarga from "../../utils/PantallaCarga";
import React, { useState, useEffect } from 'react';
import './Gastos.css';
import './Cierre.css';
import { db } from '../../../firebase';
import { collection, query, where, getDocs, addDoc, orderBy, Timestamp } from 'firebase/firestore';
import { getAuth } from 'firebase/auth'; 
import { FiLock, FiArchive, FiX, FiAlertTriangle } from 'react-icons/fi';
import toast from 'react-hot-toast';

const Cuentas = () => {
  const [ordenesTurno, setOrdenesTurno] = useState([]);
  const [totalEfectivo, setTotalEfectivo] = useState(0);
  const [totalQR, setTotalQR] = useState(0);
  const [saldoInicial, setSaldoInicial] = useState(0); 
  const [fondoCambio, setFondoCambio] = useState(100); 
  
  const [historialCierres, setHistorialCierres] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);

  // NUEVO ESTADO PARA EL MODAL DE CONFIRMACIÓN
  const [pestana, setPestana] = useState('ventas');
  const [mostrarModalConfirmacion, setMostrarModalConfirmacion] = useState(false);

  const auth = getAuth();
  const usuarioActivo = auth.currentUser?.email || auth.currentUser?.displayName || "Administrador (No logueado)";

  useEffect(() => {
    cargarDatos();
  }, []);

  const cargarDatos = async () => {
    try {
      const qCierres = query(collection(db, "cierres_caja"), orderBy("fecha", "desc"));
      const snapCierres = await getDocs(qCierres);
      const listaCierres = [];
      snapCierres.forEach(doc => {
        listaCierres.push({ id: doc.id, ...doc.data() });
      });
      setHistorialCierres(listaCierres);

      let ultimoCierreDate = null;
      if (listaCierres.length > 0) {
        setSaldoInicial(listaCierres[0].fondoCierre || 0);
        ultimoCierreDate = new Date(listaCierres[0].fecha);
      } else {
        setSaldoInicial(0);
      }

      // Ventas hechas en "Vender" desde el último cierre (o desde hoy a las 00:00 si nunca se cerró)
      const desde = ultimoCierreDate || new Date(new Date().setHours(0, 0, 0, 0));
      const snapVentas = await getDocs(query(collection(db, "ventas"), where("fecha", ">", Timestamp.fromDate(desde))));

      let e = 0, q_val = 0;
      let listaOrdenes = [];

      snapVentas.forEach(doc => {
        const v = doc.data();
        const fecha = v.fecha && v.fecha.toDate ? v.fecha.toDate() : new Date(v.fecha);
        if (isNaN(fecha)) return;
        const qr = Number(v.montoQR) || 0;
        // Efectivo que realmente quedó en el cajón = lo recibido menos el cambio devuelto
        const efectivo = Math.max(0, (Number(v.montoEfectivo) || 0) - (Number(v.cambioEntregado) || 0));
        listaOrdenes.push({
          id: doc.id, fechaPago: fecha.toISOString(), cliente: v.vendedor || "Venta", tipoPedido: "Venta",
          pagoEfectivo: efectivo, pagoQR: qr, total: Number(v.total) || 0,
          efectivoEntregadoPorCliente: Number(v.montoEfectivo) || 0, vueltoEntregado: Number(v.cambioEntregado) || 0
        });
        e += efectivo;
        q_val += qr;
      });
      
      listaOrdenes.sort((a, b) => new Date(b.fechaPago) - new Date(a.fechaPago));
      setOrdenesTurno(listaOrdenes);
      setTotalEfectivo(e);
      setTotalQR(q_val);

      const saldoFisico = e + (listaCierres.length > 0 ? listaCierres[0].fondoCierre : 0); 
      let sobrante = saldoFisico % 100; 
      let sugerido = sobrante + 100; 
      
      if (saldoFisico < sugerido) sugerido = saldoFisico;
      setFondoCambio(sugerido);

    } catch {
      toast.error("Error al cargar los datos financieros.");
    } finally {
      setCargando(false);
    }
  };

  const imprimirTicketCierre = (datosCierre) => {
    const ventanaImpresion = window.open('', '_blank', 'width=300,height=600');
    ventanaImpresion.document.write(`
      <html><head><title>Arqueo de Caja</title><style>
        @page { margin: 0; } 
        body { font-family: 'Courier New', Courier, monospace; font-size: 13px; padding: 10px; width: 260px; color: #000; }
        .text-center { text-align: center; } 
        .bold { font-weight: bold; } 
        .divider { border-top: 1px dashed #000; margin: 8px 0; } 
        .row { display: flex; justify-content: space-between; margin: 4px 0; }
      </style></head><body>
        <h3 class="text-center" style="margin: 0;">LA PREVIA MUÑOZ</h3>
        <h4 class="text-center" style="margin: 5px 0 0 0;">REPORTE DE CIERRE DE TURNO</h4>
        <div class="divider"></div>
        <div class="row"><span>Fecha:</span><span>${new Date(datosCierre.fecha).toLocaleDateString()}</span></div>
        <div class="row"><span>Hora:</span><span>${new Date(datosCierre.fecha).toLocaleTimeString()}</span></div>
        <div class="row"><span>Cajero:</span><span>${datosCierre.usuario}</span></div>
        <div class="divider"></div>
        <p class="text-center bold" style="margin: 5px 0;">--- INGRESOS DEL TURNO ---</p>
        <div class="row"><span>Fondo Inicial (Apertura):</span><span>${datosCierre.fondoApertura.toFixed(2)}</span></div>
        <div class="row"><span>Ventas Efectivo:</span><span>+ ${datosCierre.ventasEfectivo.toFixed(2)}</span></div>
        <div class="row bold"><span>EFECTIVO EN CAJÓN:</span><span>${(datosCierre.fondoApertura + datosCierre.ventasEfectivo).toFixed(2)} Bs</span></div>
        <br>
        <div class="row"><span>Ventas QR/Transf:</span><span>${datosCierre.ventasQR.toFixed(2)}</span></div>
        <div class="row bold"><span>TOTAL GANADO:</span><span>${datosCierre.totalVendido.toFixed(2)} Bs</span></div>
        <div class="divider"></div>
        <p class="text-center bold" style="margin: 5px 0;">--- RETIRO Y CAJA CHICA ---</p>
        <div class="row"><span>Se deja en Caja:</span><span>${datosCierre.fondoCierre.toFixed(2)} Bs</span></div>
        <div class="row bold" style="font-size: 16px; margin-top: 8px;"><span>EFECTIVO RETIRADO:</span><span>${datosCierre.retiroEfectivoFisico.toFixed(2)} Bs</span></div>
        <div class="divider"></div>
        <br><br><br>
        <div style="width: 180px; margin: 0 auto; border-top: 1px solid #000; text-align: center; font-size: 11px; padding-top: 5px;">
          Firma de Conformidad<br>${datosCierre.usuario}
        </div>
        <script>window.onload=function(){window.print();window.close();}</script>
      </body></html>
    `);
    ventanaImpresion.document.close();
  };

  const solicitarCierre = () => {
    if (totalEfectivo === 0 && totalQR === 0) {
      return toast.error("No hay ventas en este turno. No es necesario cerrar.");
    }
    setMostrarModalConfirmacion(true);
  };

  const ejecutarCierreReal = async () => {
    setProcesando(true);
    const toastId = toast.loading("Guardando cierre...");
    
    const ventasHoy = totalEfectivo + totalQR;
    const efectivoFisicoTotal = totalEfectivo + saldoInicial;
    const efectivoLlevadoACasa = efectivoFisicoTotal - fondoCambio;
    const granTotalGeneral = saldoInicial + ventasHoy;

    try {
      const datosCierre = {
        fecha: new Date().toISOString(),
        usuario: usuarioActivo || "Desconocido",
        ventasEfectivo: Number(totalEfectivo) || 0,
        ventasQR: Number(totalQR) || 0,
        totalVendido: Number(ventasHoy) || 0,
        fondoApertura: Number(saldoInicial) || 0,
        efectivoFisicoEnCajon: Number(efectivoFisicoTotal) || 0,
        fondoCierre: Number(fondoCambio) || 0, 
        retiroEfectivoFisico: Number(efectivoLlevadoACasa) || 0,
        retiroQRDineroBanco: Number(totalQR) || 0,
        retiroGananciaTotal: Number(efectivoLlevadoACasa + totalQR) || 0,
        granTotalFlujo: Number(granTotalGeneral) || 0
      };

      await addDoc(collection(db, "cierres_caja"), datosCierre);
      imprimirTicketCierre(datosCierre);

      toast.success("¡Cierre exitoso! Turno reiniciado.", { id: toastId });
      setMostrarModalConfirmacion(false);
      cargarDatos(); 
    } catch (e) {
      console.error("ERROR DETALLADO FIREBASE:", e); 
      toast.error("Error al guardar. Revisa la consola o las Reglas de Firebase.", { id: toastId });
    } finally {
      setProcesando(false);
    }
  };

  if (cargando) return <PantallaCarga enLinea />;

  const ventasHoy = totalEfectivo + totalQR;
  const efectivoFisicoTotal = totalEfectivo + saldoInicial;
  const retiroEfectivoFisico = efectivoFisicoTotal - fondoCambio;
  const retiroTotal = retiroEfectivoFisico + totalQR;
  const bs = (n) => `Bs ${(Number(n) || 0).toFixed(2)}`;
  const hora = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const fechaLarga = (iso) => new Date(iso).toLocaleDateString('es-BO', { day: 'numeric', month: 'short' });
  const faltaFondo = fondoCambio > efectivoFisicoTotal;

  return (
    <div className="gs gs--meses cd">
      <div className="gs-hero">
        <div className="gs-hero-tit">
          <span className="gs-hero-ico"><FiArchive /></span>
          <div><h3>Cierre del día</h3><p>{usuarioActivo}</p></div>
        </div>
        <div className="gs-hero-tiles">
          <div><small>Efectivo</small><b>{bs(totalEfectivo)}</b></div>
          <div><small>QR</small><b>{bs(totalQR)}</b></div>
          <div><small>Vendido</small><b>{bs(ventasHoy)}</b></div>
        </div>
      </div>

      <section className="cd-card">
        <h4>Efectivo en el cajón</h4>
        <div className="cd-suma">
          <span>Caja chica del cierre anterior</span><b>{bs(saldoInicial)}</b>
          <span>Ventas en efectivo de hoy</span><b>+ {bs(totalEfectivo)}</b>
          <span className="cd-total">Debes tener en el cajón</span><b className="cd-total">{bs(efectivoFisicoTotal)}</b>
        </div>
      </section>

      <section className="cd-card">
        <h4>¿Cuánto dejas para mañana?</h4>
        <div className="cd-campo">
          <span>Bs</span>
          <input type="number" inputMode="decimal" min="0" value={fondoCambio} onChange={(e) => setFondoCambio(Number(e.target.value))} aria-label="Dinero que se deja en el cajón" />
        </div>
        {faltaFondo && <small className="cd-aviso">Es más de lo que hay en el cajón.</small>}
        <div className="cd-reparto">
          <div className="cd-verde"><small>Te llevas en efectivo</small><b>{bs(retiroEfectivoFisico)}</b></div>
          <div className="cd-rosa"><small>QR al banco</small><b>{bs(totalQR)}</b></div>
          <div className="cd-total-caja"><small>Total que te llevas</small><b>{bs(retiroTotal)}</b></div>
        </div>
        <button type="button" className="btn btn--primario btn--bloque gs-guardar" onClick={solicitarCierre} disabled={faltaFondo}><FiLock /> Cerrar el día</button>
      </section>

      <div className="gs-pestanas" role="tablist">
        {[['ventas', `Ventas (${ordenesTurno.length})`], ['cierres', 'Cierres anteriores']].map(([id, nombre]) => (
          <button type="button" key={id} role="tab" aria-selected={pestana === id} className={pestana === id ? 'activa' : ''} onClick={() => setPestana(id)}>{nombre}</button>
        ))}
      </div>

      {pestana === 'ventas' && (
        ordenesTurno.length === 0 ? (
          <div className="gs-vacio"><b>Aún no hay ventas</b><small>Las ventas de Vender aparecen aquí desde el último cierre</small></div>
        ) : (
          <div className="cd-lista">
            {ordenesTurno.map(o => (
              <div key={o.id} className="cd-fila">
                <span className="cd-hora">{hora(o.fechaPago)}</span>
                <span className="cd-det">
                  <b>{o.cliente}</b>
                  <small>
                    {o.pagoEfectivo > 0 && <>Efectivo {bs(o.pagoEfectivo)}{o.vueltoEntregado > 0 ? ` (recibió ${bs(o.efectivoEntregadoPorCliente)}, cambio ${bs(o.vueltoEntregado)})` : ''}</>}
                    {o.pagoEfectivo > 0 && o.pagoQR > 0 && ' · '}
                    {o.pagoQR > 0 && <>QR {bs(o.pagoQR)}</>}
                  </small>
                </span>
                <b className="cd-monto">{bs(o.total)}</b>
              </div>
            ))}
          </div>
        )
      )}

      {pestana === 'cierres' && (
        historialCierres.length === 0 ? (
          <div className="gs-vacio"><b>Aún no hay cierres</b><small>Cuando cierres el día, quedará guardado aquí</small></div>
        ) : (
          <div className="cd-lista">
            {historialCierres.map(c => (
              <div key={c.id} className="cd-cierre">
                <div className="cd-cierre-cab"><b>{fechaLarga(c.fecha)} · {hora(c.fecha)}</b><b className="cd-monto">{bs(c.totalVendido)}</b></div>
                <small>{c.usuario}</small>
                <div className="cd-cierre-datos">
                  <span>Efectivo <b>{bs(c.ventasEfectivo)}</b></span>
                  <span>QR <b>{bs(c.ventasQR)}</b></span>
                  <span>Dejó en caja <b>{bs(c.fondoCierre)}</b></span>
                  <span>Se llevó <b>{bs(c.retiroGananciaTotal)}</b></span>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {mostrarModalConfirmacion && (
        <div className="gs-fondo" onClick={() => !procesando && setMostrarModalConfirmacion(false)}>
          <div className="gs-hoja" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Confirmar cierre">
            <div className="gs-hoja-cab">
              <div className="gs-hoja-tit"><b>¿Cerrar el día?</b><small>Se guarda el cierre y los contadores vuelven a 0</small></div>
              <button type="button" onClick={() => setMostrarModalConfirmacion(false)} aria-label="Cerrar"><FiX /></button>
            </div>
            <div className="cd-suma">
              <span>Vendido hoy</span><b>{bs(ventasHoy)}</b>
              <span>Dejas en el cajón</span><b>{bs(fondoCambio)}</b>
              <span className="cd-total">Te llevas en total</span><b className="cd-total">{bs(retiroTotal)}</b>
            </div>
            <p className="cd-nota"><FiAlertTriangle /> También se imprime el reporte del cierre.</p>
            <div className="gs-pie">
              <button type="button" className="btn btn--primario btn--bloque gs-guardar" onClick={ejecutarCierreReal} disabled={procesando}><FiLock /> {procesando ? 'Cerrando…' : 'Sí, cerrar el día'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Cuentas;
