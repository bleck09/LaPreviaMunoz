import React, { useState } from 'react';
import { FiPlus, FiTrash2, FiDollarSign, FiPieChart, FiTrendingUp, FiAlertCircle, FiSettings, FiRefreshCw, FiX, FiInfo } from 'react-icons/fi';

const PlatoCalcular = () => {
  // DICCIONARIO DE CONVERSIONES
  const FACTORES_CONVERSION = {
    "Quintal (46kg)": { valor: 46000, tipo: "g" },
    "Arroba (11.5kg)": { valor: 11500, tipo: "g" },
    "Cuartilla (2.87kg)": { valor: 2875, tipo: "g" },
    "Kilo (1000g)": { valor: 1000, tipo: "g" },
    "Libra (454g)": { valor: 454, tipo: "g" },
    "Gramo (1g)": { valor: 1, tipo: "g" },
    "Bidón (5 Litros)": { valor: 5000, tipo: "ml" },
    "Litro (1000ml)": { valor: 1000, tipo: "ml" },
    "Mililitro (1ml)": { valor: 1, tipo: "ml" },
    "Maple (30u)": { valor: 30, tipo: "u" },
    "Docena (12u)": { valor: 12, tipo: "u" },
    "Unidad (1u)": { valor: 1, tipo: "u" }
  };

  // SISTEMA DE PESTAÑAS EN LA RAM
  const [recetas, setRecetas] = useState([
    {
      id: Date.now(),
      nombre: "Nueva Receta 1",
      porcentaje: 30,
      precioReal: "",
      ingredientes: []
    }
  ]);
  const [tabActiva, setTabActiva] = useState(recetas[0].id);

  // Obtener la receta que estamos viendo actualmente
  const recetaActual = recetas.find(r => r.id === tabActiva) || recetas[0];

  // FUNCIONES PARA MANEJAR LAS PESTAÑAS (RAM)
  const crearNuevaPestaña = () => {
    const nueva = {
      id: Date.now(),
      nombre: `Nueva Receta ${recetas.length + 1}`,
      porcentaje: 30,
      precioReal: "",
      ingredientes: []
    };
    setRecetas([...recetas, nueva]);
    setTabActiva(nueva.id);
  };

  const cerrarPestaña = (id) => {
    if (recetas.length === 1) return; // No cerrar si es la última
    const nuevas = recetas.filter(r => r.id !== id);
    setRecetas(nuevas);
    if (tabActiva === id) setTabActiva(nuevas[0].id);
  };

  const actualizarRecetaActual = (campo, valor) => {
    setRecetas(prev => prev.map(r => r.id === tabActiva ? { ...r, [campo]: valor } : r));
  };

  // FUNCIONES PARA MANEJAR INGREDIENTES EN LA TABLA
  const agregarIngrediente = () => {
    const nuevoIng = { 
      id: Date.now(), 
      nombre: "", 
      cantidadCompra: 1, 
      unidadCompra: "Kilo (1000g)", 
      precioCompra: "", 
      unidadReceta: "g", 
      cantidadUsada: "" 
    };
    actualizarRecetaActual('ingredientes', [...recetaActual.ingredientes, nuevoIng]);
  };

  const actualizarIngrediente = (idIng, campo, valor) => {
    const ingredientesActualizados = recetaActual.ingredientes.map(ing => {
      if (ing.id === idIng) {
        let nuevoIng = { ...ing, [campo]: valor };
        if (campo === "unidadCompra") {
          const info = FACTORES_CONVERSION[valor];
          if (info) nuevoIng.unidadReceta = info.tipo;
        }
        return nuevoIng;
      }
      return ing;
    });
    actualizarRecetaActual('ingredientes', ingredientesActualizados);
  };

  const eliminarIngrediente = (idIng) => {
    actualizarRecetaActual('ingredientes', recetaActual.ingredientes.filter(ing => ing.id !== idIng));
  };

  const limpiarTablero = () => {
    actualizarRecetaActual('nombre', "Receta Limpia");
    actualizarRecetaActual('precioReal', "");
    actualizarRecetaActual('ingredientes', []);
  };

  // MATEMÁTICA DEL COSTEO
  const costoTotalReceta = recetaActual.ingredientes.reduce((total, ing) => {
    const costo = parseFloat(ing.precioCompra) || 0;
    const cantidadComprada = parseFloat(ing.cantidadCompra) || 0;
    const infoConversion = FACTORES_CONVERSION[ing.unidadCompra];
    
    if (costo === 0 || cantidadComprada === 0 || !infoConversion) return total;

    const rendimientoRealMinimo = cantidadComprada * infoConversion.valor;
    const cantidadUsada = parseFloat(ing.cantidadUsada) || 0;
    
    const costoPorcion = (costo / rendimientoRealMinimo) * cantidadUsada;
    return total + costoPorcion;
  }, 0);

  // Lógica de las dos estrategias de precio
  const porcentaje = parseFloat(recetaActual.porcentaje) || 0;
  
  // 1. Margen Directo (Costo + 30%)
  const precioMargenDirecto = costoTotalReceta + (costoTotalReceta * (porcentaje / 100));
  
  // 2. Food Cost Gastronómico (El costo representa el 30% del precio total)
  const precioFoodCost = porcentaje > 0 ? (costoTotalReceta / (porcentaje / 100)) : 0;

  // Lógica real de evaluación
  const precioReal = parseFloat(recetaActual.precioReal) || 0;
  const gananciaBruta = precioReal > 0 ? (precioReal - costoTotalReceta) : 0;
  
  // Siempre evaluamos la salud financiera con el Food Cost (Es la métrica universal de restaurantes)
  const foodCostReal = precioReal > 0 ? ((costoTotalReceta / precioReal) * 100) : 0;

  const evaluarSalud = () => {
    if (precioReal === 0) return { color: '#888', texto: "Asigna un precio de venta para evaluar.", icono: <FiAlertCircle/> };
    
    if (foodCostReal <= 35) return { color: '#4caf50', texto: "¡Excelente! Tu costo de ingredientes es bajo. Tienes buen margen libre para sueldos, alquileres y tu ganancia.", icono: <FiTrendingUp/> };
    if (foodCostReal <= 50) return { color: '#ffb300', texto: "Costo Aceptable pero Riesgoso. Gastas mucho en ingredientes, te quedará poco para cubrir gastos fijos.", icono: <FiAlertCircle/> };
    return { color: '#ff4444', texto: "¡Pérdida Crítica! El costo de la receta es altísimo comparado con el precio de venta. Sube el precio o reduce porciones.", icono: <FiAlertCircle/> };
  };

  const salud = evaluarSalud();

  return (
    <div style={{ padding: '2rem', maxWidth: '1400px', margin: 'auto', color: '#fff' }}>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', background: 'rgba(255,255,255,0.02)', padding: '15px 20px', borderRadius: '12px', border: '1px solid #333' }}>
        <div>
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}><FiSettings color="#2196f3"/> Área de Pruebas y Costeo</h2>
          <p style={{ color: '#888', margin: '5px 0 0 0', fontSize: '0.9rem' }}>Los datos aquí son temporales (RAM) para no saturar tu base de datos.</p>
        </div>
        <button onClick={limpiarTablero} style={{ background: '#333', color: '#fff', padding: '10px 20px', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <FiRefreshCw size={16}/> Limpiar Receta
        </button>
      </div>

      {/* SISTEMA DE PESTAÑAS (TABS) EN RAM */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', overflowX: 'auto', paddingBottom: '5px' }}>
        {recetas.map(r => (
          <div key={r.id} style={{ display: 'flex', alignItems: 'center', background: tabActiva === r.id ? '#2196f3' : '#222', borderRadius: '8px', padding: '8px 15px', cursor: 'pointer', border: tabActiva === r.id ? '1px solid #2196f3' : '1px solid #444', transition: '0.2s' }}>
            <span onClick={() => setTabActiva(r.id)} style={{ fontWeight: 'bold', marginRight: '10px' }}>
              {r.nombre || "Sin nombre"}
            </span>
            {recetas.length > 1 && (
              <FiX onClick={() => cerrarPestaña(r.id)} style={{ color: tabActiva === r.id ? '#fff' : '#aaa' }} />
            )}
          </div>
        ))}
        <button onClick={crearNuevaPestaña} style={{ background: 'rgba(33, 150, 243, 0.1)', color: '#2196f3', border: '1px dashed #2196f3', padding: '8px 15px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '5px' }}>
          <FiPlus/> Nueva Prueba
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1.2fr', gap: '2rem', alignItems: 'start' }}>
        
        {/* PANEL IZQUIERDO: CONSTRUCTOR DE RECETAS */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          <div style={{ background: '#1a1a1a', padding: '25px', borderRadius: '16px', border: '1px solid #333' }}>
            <div style={{ display: 'flex', gap: '20px', alignItems: 'end' }}>
              <div style={{ flex: 2 }}>
                <label style={{ color: '#aaa', fontSize: '0.9rem', marginBottom: '8px', display: 'block' }}>Nombre del Plato</label>
                <input type="text" value={recetaActual.nombre} onChange={(e) => actualizarRecetaActual('nombre', e.target.value)} placeholder="Ej. Hamburguesa Doble" style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', fontSize: '1.2rem', outline: 'none' }} />
              </div>

              <div style={{ flex: 1 }}>
                <label style={{ color: '#aaa', fontSize: '0.9rem', marginBottom: '8px', display: 'block' }}>Porcentaje Objetivo</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <input type="number" value={recetaActual.porcentaje} onChange={(e) => actualizarRecetaActual('porcentaje', e.target.value)} style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #2196f3', background: '#222', color: '#2196f3', fontSize: '1.2rem', fontWeight: 'bold', outline: 'none', textAlign: 'center' }} />
                  <span style={{ color: '#888', fontSize: '1.2rem' }}>%</span>
                </div>
              </div>
            </div>
          </div>

          {/* TABLA COMPACTA DE INGREDIENTES */}
          <div style={{ background: '#1a1a1a', padding: '25px', borderRadius: '16px', border: '1px solid #333' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
              <h3 style={{ margin: '0', color: '#fff', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FiPieChart color="#ff6b00"/> Lista de Ingredientes
              </h3>
              <button onClick={agregarIngrediente} style={{ background: '#4caf50', color: '#fff', border: 'none', padding: '8px 15px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <FiPlus size={16}/> Añadir Fila
              </button>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '700px' }}>
                <thead>
                  <tr style={{ color: '#888', fontSize: '0.8rem', textTransform: 'uppercase' }}>
                    <th style={{ padding: '10px 5px', width: '25%' }}>Ingrediente</th>
                    <th style={{ padding: '10px 5px', width: '25%' }}>Formato de Compra</th>
                    <th style={{ padding: '10px 5px', width: '15%' }}>Precio Pago</th>
                    <th style={{ padding: '10px 5px', width: '20%' }}>Cant. Receta</th>
                    <th style={{ padding: '10px 5px', width: '10%', textAlign: 'right' }}>Costo</th>
                    <th style={{ padding: '10px 5px', width: '5%' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {recetaActual.ingredientes.map((ing) => {
                    const infoConversion = FACTORES_CONVERSION[ing.unidadCompra];
                    const cantidadComprada = parseFloat(ing.cantidadCompra) || 0;
                    const costoMercado = parseFloat(ing.precioCompra) || 0;
                    const usoReceta = parseFloat(ing.cantidadUsada) || 0;
                    
                    const rendimientoTotal = cantidadComprada * (infoConversion?.valor || 1);
                    const costoFila = rendimientoTotal > 0 ? (costoMercado / rendimientoTotal) * usoReceta : 0;

                    return (
                      <tr key={ing.id} style={{ borderBottom: '1px solid #2a2a2a' }}>
                        <td style={{ padding: '5px' }}>
                          <input type="text" placeholder="Ej. Tomate" value={ing.nombre} onChange={(e) => actualizarIngrediente(ing.id, 'nombre', e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #444', background: '#111', color: '#fff', outline: 'none' }} />
                        </td>
                        <td style={{ padding: '5px' }}>
                          <div style={{ display: 'flex', gap: '5px' }}>
                            <input type="number" step="0.1" placeholder="Cant" value={ing.cantidadCompra} onChange={(e) => actualizarIngrediente(ing.id, 'cantidadCompra', e.target.value)} style={{ width: '60px', padding: '8px', borderRadius: '4px', border: '1px solid #444', background: '#111', color: '#fff', outline: 'none' }} />
                            <select value={ing.unidadCompra} onChange={(e) => actualizarIngrediente(ing.id, 'unidadCompra', e.target.value)} style={{ flex: 1, padding: '8px', borderRadius: '4px', border: '1px solid #444', background: '#111', color: '#fff', outline: 'none', fontSize: '0.85rem' }}>
                              <optgroup label="Pesos">
                                <option value="Quintal (46kg)">Quintal (46 kg)</option>
                                <option value="Arroba (11.5kg)">Arroba (11.5 kg)</option>
                                <option value="Cuartilla (2.87kg)">Cuartilla (2.87 kg)</option>
                                <option value="Kilo (1000g)">Kilo</option>
                                <option value="Libra (454g)">Libra</option>
                              </optgroup>
                              <optgroup label="Líquidos">
                                <option value="Bidón (5 Litros)">Bidón (5 Litros)</option>
                                <option value="Litro (1000ml)">Litro</option>
                              </optgroup>
                              <optgroup label="Unidades">
                                <option value="Maple (30u)">Maple (30 u)</option>
                                <option value="Docena (12u)">Docena</option>
                                <option value="Unidad (1u)">Unidad (1 u)</option>
                              </optgroup>
                            </select>
                          </div>
                        </td>
                        <td style={{ padding: '5px' }}>
                          <input type="number" step="0.50" placeholder="Bs." value={ing.precioCompra} onChange={(e) => actualizarIngrediente(ing.id, 'precioCompra', e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #444', background: '#111', color: '#fff', outline: 'none' }} />
                        </td>
                        <td style={{ padding: '5px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,107,0,0.1)', border: '1px solid #ff6b00', borderRadius: '4px', paddingRight: '5px' }}>
                            <input type="number" step="0.01" placeholder="Uso" value={ing.cantidadUsada} onChange={(e) => actualizarIngrediente(ing.id, 'cantidadUsada', e.target.value)} style={{ width: '100%', padding: '8px', border: 'none', background: 'transparent', color: '#fff', outline: 'none', fontWeight: 'bold' }} />
                            <span style={{ color: '#ff6b00', fontSize: '0.85rem', fontWeight: 'bold' }}>{ing.unidadReceta}</span>
                          </div>
                        </td>
                        <td style={{ padding: '5px', textAlign: 'right', color: '#ff6b00', fontWeight: 'bold', fontSize: '0.9rem' }}>
                          {costoFila > 0 ? `${costoFila.toFixed(2)}` : '--'}
                        </td>
                        <td style={{ padding: '5px', textAlign: 'center' }}>
                          <button onClick={() => eliminarIngrediente(ing.id)} style={{ background: 'transparent', color: '#ff4444', border: 'none', cursor: 'pointer' }}>
                            <FiTrash2 size={18}/>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

          </div>
        </div>

        {/* PANEL DERECHO: TICKET DE RESULTADOS Y EXPLICACIONES */}
        <div style={{ position: 'sticky', top: '20px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
          
          <div style={{ background: '#16161a', padding: '25px', borderRadius: '16px', border: '1px solid #333', boxShadow: '0 20px 40px rgba(0,0,0,0.5)' }}>
            <h3 style={{ margin: '0 0 20px 0', color: '#fff', fontSize: '1.2rem', textAlign: 'center', borderBottom: '1px solid #333', paddingBottom: '15px' }}>
              Ficha de Rentabilidad
              <div style={{ color: '#2196f3', fontSize: '1rem', marginTop: '5px' }}>{recetaActual.nombre || "Plato sin nombre"}</div>
            </h3>

            {/* 1. Costo Base */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <span style={{ color: '#aaa', fontSize: '0.9rem' }}>Costo Exacto de Ingredientes:</span>
              <span style={{ color: '#ff6b00', fontSize: '1.5rem', fontWeight: 'bold' }}>{costoTotalReceta.toFixed(2)} Bs</span>
            </div>

            {/* 2. SUGERENCIAS DE PRECIO MÚLTIPLES */}
            <div style={{ background: '#222', borderRadius: '12px', border: '1px solid #444', padding: '15px', marginBottom: '20px' }}>
              <h4 style={{ color: '#fff', margin: '0 0 10px 0', fontSize: '0.95rem' }}>Estrategias de Venta Sugeridas</h4>
              
              {/* Opción A: Margen Directo */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '10px', borderBottom: '1px solid #333', marginBottom: '10px' }}>
                <div>
                  <span style={{ color: '#aaa', fontSize: '0.85rem', display: 'block' }}>Margen Directo (+{recetaActual.porcentaje}%)</span>
                  <span style={{ color: '#666', fontSize: '0.7rem' }}>Sumar tu ganancia al costo base</span>
                </div>
                <strong style={{ color: '#fff', fontSize: '1.2rem' }}>{precioMargenDirecto.toFixed(2)} Bs</strong>
              </div>

              {/* Opción B: Food Cost (Restaurantes) */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ color: '#aaa', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <FiTrendingUp color="#4caf50"/> Food Cost ({recetaActual.porcentaje}%)
                  </span>
                  <span style={{ color: '#666', fontSize: '0.7rem' }}>Regla de oro gastronómica</span>
                </div>
                <strong style={{ color: '#4caf50', fontSize: '1.3rem' }}>{precioFoodCost.toFixed(2)} Bs</strong>
              </div>
            </div>

            {/* EXPLICACIÓN EDUCATIVA */}
            <div style={{ background: 'rgba(33, 150, 243, 0.05)', border: '1px solid rgba(33, 150, 243, 0.2)', borderRadius: '8px', padding: '12px', marginBottom: '20px', display: 'flex', gap: '10px' }}>
              <FiInfo color="#2196f3" size={20} style={{ flexShrink: 0, marginTop: '2px' }}/>
              <span style={{ color: '#aaa', fontSize: '0.8rem', lineHeight: '1.5' }}>
                <strong>¿Qué es el Food Cost?</strong> Es el estándar de los restaurantes. Significa que el costo de tus ingredientes solo debe representar el {recetaActual.porcentaje}% del precio de venta. 
                El otro {100 - recetaActual.porcentaje}% te servirá para pagar mozos, agua, luz, y que te quede <strong>Ganancia Real a tu bolsillo.</strong>
              </span>
            </div>

            {/* 3. Input Precio Real */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{ color: '#2196f3', fontSize: '0.9rem', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 'bold' }}>
                <FiDollarSign/> ¿A cuánto vas a vender el plato?
              </label>
              <input type="number" step="0.50" placeholder="Ingresa tu precio final" value={recetaActual.precioReal} onChange={(e) => actualizarRecetaActual('precioReal', e.target.value)} style={{ width: '100%', padding: '15px', borderRadius: '8px', border: '2px solid #2196f3', background: '#000', color: '#2196f3', fontSize: '1.5rem', fontWeight: 'bold', outline: 'none', textAlign: 'center' }} />
            </div>

            {/* 4. Ganancia Neta */}
            <div style={{ background: '#111', padding: '15px', borderRadius: '8px', border: '1px solid #333', marginBottom: '15px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <span style={{ color: '#888', fontSize: '0.9rem' }}>Ganancia Bruta por plato:</span>
                <span style={{ color: gananciaBruta > 0 ? '#4caf50' : '#ff4444', fontSize: '1.2rem', fontWeight: 'bold' }}>
                  {gananciaBruta > 0 ? '+' : ''}{gananciaBruta.toFixed(2)} Bs
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#888', fontSize: '0.9rem' }}>Tu Food Cost (Porcentaje):</span>
                <span style={{ color: salud.color, fontSize: '1.2rem', fontWeight: 'bold' }}>
                  {precioReal > 0 ? foodCostReal.toFixed(1) : "0.0"} %
                </span>
              </div>
            </div>

            {/* 5. Veredicto Final */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '15px', background: `${salud.color}15`, border: `1px solid ${salud.color}40`, borderRadius: '8px', color: salud.color, fontWeight: 'bold', fontSize: '0.85rem', lineHeight: '1.4' }}>
              <div style={{ fontSize: '1.5rem' }}>{salud.icono}</div>
              <div>{salud.texto}</div>
            </div>

          </div>
        </div>

      </div>
    </div>
  );
};

export default PlatoCalcular;