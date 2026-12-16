import PantallaCarga from "../../utils/PantallaCarga";
import React, { useState, useEffect } from 'react';
import { db } from '../../../firebase'; 
import { collection, getDocs, doc, updateDoc, query, where } from 'firebase/firestore';
import toast from 'react-hot-toast';

const Caja = () => {
  const [ordenesPendientes, setOrdenesPendientes] = useState([]);
  const [ordenSeleccionada, setOrdenSeleccionada] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);

  // Estados del Formulario de Pago
  const [montoEfectivo, setMontoEfectivo] = useState("");
  const [montoQR, setMontoQR] = useState("");

  const cargarCuentasPendientes = async () => {
    try {
      const q = query(
        collection(db, "ordenes"), 
        where("estadoPago", "==", "Pendiente")
      );
      const querySnapshot = await getDocs(q);
      const lista = [];
      querySnapshot.forEach((doc) => {
        lista.push({ id: doc.id, ...doc.data() });
      });
      setOrdenesPendientes(lista);
    } catch (error) {
      console.error(error);
      toast.error("Error al cargar cuentas pendientes.");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarCuentasPendientes();
  }, []);

  const seleccionarOrden = (orden) => {
    setOrdenSeleccionada(orden);
    setMontoEfectivo(orden.total.toString());
    setMontoQR("0");
  };

  // Función Maestra de Impresión Térmica de Caja para Cliente (Recibo de Pago)
  const imprimirTicketFactura = (orden, efectivo, qr, vuelto) => {
    const ventanaImpresion = window.open('', '_blank', 'width=300,height=600');
    
    const filasProductos = orden.productos.map(prod => `
      <tr>
        <td style="padding: 3px 0;">${prod.cantidad} x ${prod.nombre}</td>
        <td style="text-align: right; padding: 3px 0;">${(prod.cantidad * prod.precio).toFixed(2)}</td>
      </tr>
    `).join('');

    ventanaImpresion.document.write(`
      <html>
        <head>
          <title>Recibo La Previa Muñoz</title>
          <style>
            @page { margin: 0; }
            body { font-family: 'Courier New', Courier, monospace; font-size: 13px; padding: 10px; width: 260px; color: #000; }
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            .bold { font-weight: bold; }
            .divider { border-top: 1px dashed #000; margin: 8px 0; }
            table { width: 100%; border-collapse: collapse; }
          </style>
        </head>
        <body>
          <h3 class="text-center" style="margin: 0;">🔥 FUEGO SAGRADO 🔥</h3>
          <p class="text-center" style="margin: 2px 0; font-size: 11px;">Cochabamba - Bolivia</p>
          <div class="divider"></div>
          <p style="margin: 3px 0;"><b>Ubicación:</b> ${orden.tipoPedido === "Mesa" ? `Mesa ${orden.numeroMesa}` : 'Para Llevar'}</p>
          <p style="margin: 3px 0;"><b>Cliente:</b> ${orden.cliente || 'General'}</p>
          <p style="margin: 3px 0;"><b>Fecha:</b> ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}</p>
          <div class="divider"></div>
          <table>
            <thead>
              <tr class="bold" style="border-bottom: 1px solid #000;">
                <td style="padding-bottom: 5px;">Detalle</td>
                <td style="text-align: right; padding-bottom: 5px;">Subt (Bs)</td>
              </tr>
            </thead>
            <tbody>
              ${filasProductos}
            </tbody>
          </table>
          <div class="divider"></div>
          <p class="text-right bold" style="font-size: 16px; margin: 5px 0;">TOTAL COBRADO: ${orden.total.toFixed(2)} Bs</p>
          <p style="margin: 3px 0;"><b>Pagó Efectivo:</b> ${efectivo} Bs</p>
          <p style="margin: 3px 0;"><b>Pagó QR:</b> ${qr} Bs</p>
          <p style="margin: 3px 0; color: ${vuelto >= 0 ? '#000' : 'red'};"><b>Vuelto:</b> ${vuelto.toFixed(2)} Bs</p>
          <div class="divider"></div>
          <p class="text-center bold" style="font-size: 11px; margin: 0;">¡GRACIAS POR SU VISITA Y PREFERENCIA!</p>
          <script>
            window.onload = function() {
              window.print();
              window.close();
            }
          </script>
        </body>
      </html>
    `);
    ventanaImpresion.document.close();
  };

  const totalPagado = (parseFloat(montoEfectivo) || 0) + (parseFloat(montoQR) || 0);
  const cambio = ordenSeleccionada ? totalPagado - ordenSeleccionada.total : 0;

  const cerrarCuenta = async () => {
    if (!ordenSeleccionada) return;
    if (totalPagado < ordenSeleccionada.total) {
      toast.error("El pago ingresado no cubre el total de la cuenta.");
      return;
    }

    setProcesando(true);
    toast.loading("Procesando pago y liberando mesa...", { id: "caja" });

    try {
      // Registrar el cobro y cerrar la cuenta en la Base de Datos
      const ordenRef = doc(db, "ordenes", ordenSeleccionada.id);
      await updateDoc(ordenRef, {
        estadoPago: "Pagado",
        pagoEfectivo: parseFloat(montoEfectivo) || 0,
        pagoQR: parseFloat(montoQR) || 0,
        fechaPago: new Date().toISOString()
      });

      // Imprimir el ticket de Caja para el cliente
      imprimirTicketFactura(
        ordenSeleccionada, 
        montoEfectivo, 
        montoQR, 
        cambio
      );

      toast.success("¡Cuenta cerrada e impresa con éxito!", { id: "caja" });
      setOrdenSeleccionada(null);
      setMontoEfectivo("");
      setMontoQR("");
      cargarCuentasPendientes();

    } catch (error) {
      console.error(error);
      toast.error("Error al procesar el cobro.", { id: "caja" });
    } finally {
      setProcesando(false);
    }
  };

  if (cargando) return <PantallaCarga enLinea />;

  return (
    <div className="modulo-caja" style={{ display: 'flex', height: 'calc(100vh - 80px)', gap: '1rem', padding: '1rem' }}>
      
      {/* CUENTAS PENDIENTES (Izquierda) */}
      <div style={{ flex: 1, overflowY: 'auto' }}>
        <h2 style={{ color: '#fff', marginTop: 0, marginBottom: '1.5rem' }}>🗄️ Caja: Cuentas Pendientes</h2>
        
        {ordenesPendientes.length === 0 ? (
          <div style={{ color: '#888', fontStyle: 'italic', padding: '2rem', background: 'rgba(255,255,255,0.02)', borderRadius: '12px', textAlign: 'center' }}>
            No hay mesas con cuentas pendientes. ¡Excelente!
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '1rem' }}>
            {ordenesPendientes.map(orden => (
              <div 
                key={orden.id} 
                onClick={() => seleccionarOrden(orden)}
                style={{ 
                  background: '#2a2a2a', 
                  padding: '1.5rem', 
                  borderRadius: '12px', 
                  cursor: 'pointer', 
                  border: ordenSeleccionada?.id === orden.id ? '2px solid #ff6b00' : '1px solid #333' 
                }}
              >
                <span style={{ fontSize: '1.5rem', display: 'block', marginBottom: '10px' }}>
                  {orden.tipoPedido === "Mesa" ? "🍽️" : "🥡"}
                </span>
                <strong style={{ color: '#fff', fontSize: '1.1rem', display: 'block' }}>
                  {orden.tipoPedido === "Mesa" ? orden.numeroMesa : orden.cliente}
                </strong>
                <span style={{ color: '#ff6b00', fontWeight: 'bold', fontSize: '1.2rem', display: 'block', marginTop: '10px' }}>
                  {orden.total.toFixed(2)} Bs
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* DETALLE Y COBRO (Derecha) */}
      <div style={{ width: '420px', background: 'rgba(255,255,255,0.05)', borderRadius: '12px', display: 'flex', flexDirection: 'column', border: '1px solid #333', overflow: 'hidden' }}>
        {ordenSeleccionada ? (
          <>
            <div style={{ padding: '1.5rem', background: '#1a1a1a', borderBottom: '1px solid #333' }}>
              <h3 style={{ margin: '0 0 5px 0', color: '#fff' }}>🧾 Detalle de Cuenta</h3>
              <p style={{ color: '#ff6b00', margin: 0, fontWeight: 'bold' }}>
                {ordenSeleccionada.tipoPedido === "Mesa" ? `Mesa ${ordenSeleccionada.numeroMesa}` : `Para Llevar - ${ordenSeleccionada.cliente}`}
              </p>
            </div>

            {/* TABLA CON DESGLOSE COMPLETO */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '1.5rem' }}>
              <table style={{ width: '100%', color: '#fff', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #444', color: '#888', fontSize: '0.9rem' }}>
                    <th style={{ textAlign: 'left', paddingBottom: '8px' }}>Plato / Bebida</th>
                    <th style={{ textAlign: 'center', paddingBottom: '8px' }}>Cant</th>
                    <th style={{ textAlign: 'right', paddingBottom: '8px' }}>Subt</th>
                  </tr>
                </thead>
                <tbody>
                  {ordenSeleccionada.productos.map((prod, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                      <td style={{ padding: '10px 0', fontWeight: 'bold' }}>{prod.nombre}</td>
                      <td style={{ textAlign: 'center', padding: '10px 0', color: '#ff6b00' }}>{prod.cantidad}</td>
                      <td style={{ textAlign: 'right', padding: '10px 0' }}>{prod.subtotal.toFixed(2)} Bs</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* FORMULARIO DE COBRO MIXTO */}
            <div style={{ padding: '1.5rem', background: '#1a1a1a', borderTop: '1px solid #333' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
                <span style={{ color: '#fff', fontSize: '1.2rem' }}>Total a Cobrar:</span>
                <strong style={{ color: '#4caf50', fontSize: '1.8rem' }}>{ordenSeleccionada.total.toFixed(2)} Bs</strong>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '1.5rem' }}>
                <div>
                  <label style={{ color: '#888', fontSize: '0.8rem', display: 'block', marginBottom: '5px' }}>💵 Efectivo (Bs)</label>
                  <input 
                    type="number" step="0.50" 
                    value={montoEfectivo} 
                    onChange={(e) => setMontoEfectivo(e.target.value)}
                    style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #555', background: '#222', color: '#fff', fontSize: '1.1rem', textAlign: 'right' }}
                  />
                </div>
                <div>
                  <label style={{ color: '#888', fontSize: '0.8rem', display: 'block', marginBottom: '5px' }}>📱 QR / Transferencia (Bs)</label>
                  <input 
                    type="number" step="0.50" 
                    value={montoQR} 
                    onChange={(e) => setMontoQR(e.target.value)}
                    style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #555', background: '#222', color: '#fff', fontSize: '1.1rem', textAlign: 'right' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px', background: cambio >= 0 ? 'rgba(76, 175, 80, 0.1)' : 'rgba(255, 68, 68, 0.1)', borderRadius: '8px', marginBottom: '1.5rem' }}>
                <span style={{ color: '#fff' }}>{cambio >= 0 ? 'Vuelto:' : 'Pendiente por pagar:'}</span>
                <strong style={{ color: cambio >= 0 ? '#4caf50' : '#ff4444', fontSize: '1.2rem' }}>
                  {Math.abs(cambio).toFixed(2)} Bs
                </strong>
              </div>

              <button 
                onClick={cerrarCuenta}
                disabled={procesando || totalPagado < ordenSeleccionada.total}
                style={{ width: '100%', padding: '1rem', background: '#4caf50', color: '#fff', border: 'none', borderRadius: '8px', fontSize: '1.2rem', fontWeight: 'bold', cursor: (procesando || totalPagado < ordenSeleccionada.total) ? 'not-allowed' : 'pointer' }}>
                {procesando ? 'Cerrando Cuenta...' : '💳 Cobrar e Imprimir Recibo'}
              </button>
            </div>
          </>
        ) : (
          <div style={{ textAlign: 'center', color: '#666', padding: '4rem' }}>
            <span style={{ fontSize: '3rem', display: 'block', marginBottom: '1rem' }}>🧾</span>
            Selecciona una mesa activa a la izquierda para ver el desglose y proceder al cobro.
          </div>
        )}
      </div>

    </div>
  );
};

export default Caja;