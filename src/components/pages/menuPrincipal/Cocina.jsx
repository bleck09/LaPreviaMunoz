import React, { useState, useEffect } from 'react';
import { db } from '../../../firebase'; 
import { collection, query, where, onSnapshot, doc, updateDoc } from 'firebase/firestore';
import toast from 'react-hot-toast';

const Cocina = () => {
  const [ordenesActivas, setOrdenesActivas] = useState([]);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    // 1. Escuchar en tiempo real órdenes que estén "Preparando" o "En Proceso"
    const q = query(
      collection(db, "ordenes"),
      where("estadoCocina", "in", ["Preparando", "En Proceso"])
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const lista = [];
      snapshot.forEach((doc) => {
        lista.push({ id: doc.id, ...doc.data() });
      });
      // Ordenar para que las más antiguas salgan primero (cola FIFO - First In, First Out)
      lista.sort((a, b) => new Date(a.fecha) - new Date(b.fecha));
      setOrdenesActivas(lista);
      setCargando(false);
    }, (error) => {
      console.error("Error en tiempo real de cocina:", error);
      toast.error("Error al conectar con la pantalla de cocina.");
    });

    return () => unsubscribe(); // Limpiar la conexión al salir de la pantalla
  }, []);

  // 2. Cambiar estado a "En Proceso" (Empezar a cocinar)
  const empezarCocinar = async (idOrden) => {
    try {
      const ordenRef = doc(db, "ordenes", idOrden);
      await updateDoc(ordenRef, {
        estadoCocina: "En Proceso"
      });
      toast.success("Orden marcada en proceso de preparación.");
    } catch {
      toast.error("No se pudo actualizar el estado de la orden.");
    }
  };

  // 3. Cambiar estado a "Listo" (Terminado)
  const terminarCocinar = async (idOrden) => {
    try {
      const ordenRef = doc(db, "ordenes", idOrden);
      await updateDoc(ordenRef, {
        estadoCocina: "Listo"
      });
      toast.success("¡Orden lista para entregar!", { icon: "🍳" });
    } catch {
      toast.error("No se pudo finalizar la orden.");
    }
  };

  // Función para calcular cuántos minutos lleva esperando la comanda
  const calcularTiempoEspera = (fechaISO) => {
    const inicio = new Date(fechaISO);
    const ahora = new Date();
    const diferenciaMs = ahora - inicio;
    const minutos = Math.floor(diferenciaMs / 60000);
    return minutos;
  };

  // Pequeño hook para actualizar los cronómetros de las tarjetas cada minuto
  const [, setTick] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => setTick(t => t + 1), 60000);
    return () => clearInterval(interval);
  }, []);

  if (cargando) return <div style={{ padding: '2rem', color: '#fff' }}>Conectando con la base de datos de cocina...</div>;

  return (
    <div className="pantalla-cocina" style={{ padding: '1rem' }}>
      <div className="content-header" style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ color: '#fff', margin: 0 }}>🧑‍🍳 Monitor de Pedidos (Cocina)</h2>
          <p style={{ color: '#888', margin: '5px 0 0 0' }}>Cola de comandas activas en tiempo real.</p>
        </div>
        <span style={{ background: '#ff6b00', color: '#fff', padding: '5px 15px', borderRadius: '20px', fontWeight: 'bold' }}>
          {ordenesActivas.length} Pendientes
        </span>
      </div>

      {ordenesActivas.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '5rem 0', color: '#666' }}>
          <span style={{ fontSize: '4rem', display: 'block', marginBottom: '1rem' }}>😴</span>
          <h3>No hay comandas pendientes</h3>
          <p>Los chefs pueden descansar un momento.</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1.5rem', alignItems: 'start' }}>
          {ordenesActivas.map(orden => {
            const minutosEspera = calcularTiempoEspera(orden.fecha);
            
            // Color de alerta según el retraso de la orden
            let colorAlerta = '#4caf50'; // Verde (estable)
            if (minutosEspera >= 10 && minutosEspera < 20) colorAlerta = '#ffb300'; // Amarillo (retrasado)
            if (minutosEspera >= 20) colorAlerta = '#f44336'; // Rojo (¡Crítico!)

            const esEnProceso = orden.estadoCocina === "En Proceso";

            return (
              <div 
                key={orden.id} 
                style={{ 
                  background: '#1a1a1a', 
                  borderRadius: '12px', 
                  border: `2px solid ${esEnProceso ? '#ffb300' : '#ff6b00'}`, 
                  overflow: 'hidden',
                  boxShadow: '0 4px 15px rgba(0,0,0,0.5)'
                }}
              >
                {/* CABECERA DE LA COMANDA */}
                <div style={{ background: esEnProceso ? 'rgba(255, 179, 0, 0.15)' : 'rgba(255, 107, 0, 0.15)', padding: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #333' }}>
                  <div>
                    <strong style={{ color: '#fff', fontSize: '1.2rem', display: 'block' }}>
                      {orden.tipoPedido === "Mesa" ? `Mesa ${orden.numeroMesa}` : "🥡 Para Llevar"}
                    </strong>
                    <small style={{ color: '#aaa' }}>Ref: #{orden.id.slice(-4).toUpperCase()}</small>
                  </div>
                  <span style={{ color: colorAlerta, fontWeight: 'bold', fontSize: '1rem' }}>
                    ⏱️ Hace {minutosEspera} min
                  </span>
                </div>

                {/* DETALLE DE PRODUCTOS A PREPARAR */}
                <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {orden.productos.map((prod, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ color: '#fff', fontSize: '1.1rem', fontWeight: 'bold' }}>
                        <span style={{ color: '#ff6b00', fontSize: '1.2rem', marginRight: '8px' }}>{prod.cantidad} x</span> 
                        {prod.nombre}
                      </span>
                    </div>
                  ))}
                </div>

                {/* BOTONES DE CONTROL DE ESTADO */}
                <div style={{ padding: '1rem', background: '#111', borderTop: '1px solid #222', display: 'flex', gap: '10px' }}>
                  {!esEnProceso ? (
                    <button 
                      onClick={() => empezarCocinar(orden.id)}
                      style={{ 
                        flex: 1, 
                        padding: '12px', 
                        background: '#ffb300', 
                        color: '#000', 
                        border: 'none', 
                        borderRadius: '8px', 
                        fontWeight: 'bold', 
                        fontSize: '1rem',
                        cursor: 'pointer' 
                      }}
                    >
                      👨‍🍳 Comenzar Preparación
                    </button>
                  ) : (
                    <button 
                      onClick={() => terminarCocinar(orden.id)}
                      style={{ 
                        flex: 1, 
                        padding: '12px', 
                        background: '#4caf50', 
                        color: '#fff', 
                        border: 'none', 
                        borderRadius: '8px', 
                        fontWeight: 'bold', 
                        fontSize: '1rem',
                        cursor: 'pointer' 
                      }}
                    >
                      ✅ Terminado / Listo
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Cocina;