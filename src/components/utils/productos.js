import { LuWine, LuBeer, LuCupSoda, LuCigarette, LuCandy, LuSparkles } from "react-icons/lu";

// Tipos de producto, nombres de variantes y agrupación por familia (Fanta → 500 ml, 2 L…)

// Cada tipo decide qué campos del formulario aparecen y con qué valores por defecto.
export const TIPOS = {
  licor: {
    etiqueta: "Licor / Vino", Icono: LuWine, ejemplo: "whisky, ron, singani, vino",
    medida: "volumen", unidad: "ml", envases: ["Botella", "Botellín", "Garrafa", "Tetra Pak", "Lata", "Otro"], envase: "Botella",
    niveles: ["Unidad", "Pack", "Caja"], nivelesDefecto: ["Unidad", "Caja"], comunes: [6, 12], categoria: "",
    tamanos: false, ayudaMarca: ["El fabricante: el nombre grande de la etiqueta.","Ej. Los Parrales, Johnnie Walker, Del Valle"], ayudaNombre: ["Cuál de sus productos es: la línea o variante, lo que está debajo de la marca.","Ej. Clásico, Etiqueta Roja, Sidra Etiqueta Blanca"], ejemploNombre: "Ej. Etiqueta Roja", ejemploMarca: "Ej. Johnnie Walker", claseEtiqueta: "Tipo", nombreEtiqueta: "Nombre"
  },
  cerveza: {
    etiqueta: "Cerveza", Icono: LuBeer, ejemplo: "Paceña, Huari, Corona",
    medida: "volumen", unidad: "ml", envases: ["Botella", "Lata", "Botellín", "Barril", "Otro"], envase: "Botella",
    niveles: ["Unidad", "Pack", "Bandeja", "Cartón", "Caja", "Cajón"], nivelesDefecto: ["Unidad", "Caja"], comunes: [12, 6, 24], categoria: "",
    tamanos: true, ayudaMarca: ["La cervecería que la hace.","Ej. Paceña, Huari, Corona"], ayudaNombre: ["La variante o tipo de cerveza.","Ej. Pilsener, Dorada, Extra"], ejemploNombre: "Ej. Paceña"
  },
  sinalcohol: {
    etiqueta: "Sin alcohol", Icono: LuCupSoda, ejemplo: "Coca, Fanta, agua, jugo",
    medida: "volumen", unidad: "ml", envases: ["Botella", "Lata", "Botellín", "Garrafón", "Tetra Pak", "Bolsa", "Otro"], envase: "Botella",
    niveles: ["Unidad", "Pack", "Bandeja", "Caja"], nivelesDefecto: ["Unidad", "Pack"], comunes: [6, 12, 24], categoria: "",
    tamanos: true, ayudaMarca: ["Quien fabrica la bebida (si lo dice la etiqueta). Si no sabes, déjalo vacío.","Ej. Coca-Cola, Pil, Guaraná"], ayudaNombre: ["El sabor o nombre de la bebida.","Ej. Fanta Naranja, Agua sin gas, Jugo de durazno"], ejemploNombre: "Ej. Fanta"
  },
  cigarro: {
    etiqueta: "Cigarros", Icono: LuCigarette, ejemplo: "cajetillas y cartones",
    medida: "ninguna", unidad: "", envases: [], envase: "",
    niveles: ["Unidad", "Cajetilla", "Cartón", "Caja"], nivelesDefecto: ["Cajetilla", "Cartón"], comunes: [20, 10], categoria: "",
    tamanos: false, categoriaAuto: "Cigarros", ayudaMarca: ["La marca de la cajetilla.","Ej. Marlboro, Lucky, Camel"], ayudaNombre: ["La variante: color o tipo.","Ej. Rojo, Box, Suave"], ejemploNombre: "Ej. Marlboro",
    ayudaNiveles: "«Unidad» es el cigarro suelto. Marca solo lo que vendas o compres."
  },
  snack: {
    etiqueta: "Snacks / Dulces", Icono: LuCandy, ejemplo: "papas, chicles, galletas",
    medida: "opcional", unidad: "g", envases: ["Bolsa", "Paquete", "Caja", "Lata", "Otro"], envase: "",
    niveles: ["Unidad", "Paquete", "Caja"], nivelesDefecto: ["Unidad", "Caja"], comunes: [6, 12, 24], categoria: "",
    tamanos: false, ayudaMarca: ["Si el empaque no dice marca, déjalo vacío.","Ej. Lays, Ricolino"], ayudaNombre: ["Lo que es, tal como lo llamas. Un dulce suelto sin marca va aquí.","Ej. Bom bom, Chocolate, Chicle de menta"], ejemploNombre: "Ej. Papas Lays"
  },
  otro: {
    etiqueta: "Otro / Propio", Icono: LuSparkles, ejemplo: "trago preparado, combo, hielo",
    medida: "ninguna", unidad: "", envases: [], envase: "",
    niveles: ["Unidad", "Pack", "Caja"], nivelesDefecto: ["Unidad"], comunes: [6, 12], categoria: "Otros",
    tamanos: false, ayudaMarca: ["Normalmente vacío: es algo tuyo, sin marca.","Ej. (déjalo vacío)"], ayudaNombre: ["Cómo lo llamas tú, claro para quien lo busque.","Ej. Trago de la casa, Combo 2 ron + coca, Bolsa de hielo"], ejemploNombre: "Ej. Trago de la casa", sinStockPorDefecto: true
  }
};

// Categorías que se sugieren según el tipo (se crean al elegirlas si todavía no existen)
export const CATEGORIAS_SUGERIDAS = {
  licor: ["Whisky", "Ron", "Singani", "Vodka", "Vino", "Espumante", "Tequila", "Gin", "Licor"],
  cerveza: ["Nacional", "Importada", "Artesanal"],
  sinalcohol: ["Gaseosas", "Aguas", "Jugos", "Energizantes", "Hielo"],
  snack: ["Dulces", "Chocolates", "Galletas", "Papas y snacks", "Chicles"],
  cigarro: [],
  otro: ["Tragos preparados", "Combos", "Otros"]
};
// Categorías antiguas (sin tipo guardado) se asignan por su nombre; "Otros" sirve para cualquier tipo
const TIPO_ANTIGUO = { licores: "licor", vinos: "licor", singani: "licor", whisky: "licor", ron: "licor", vodka: "licor", cervezas: "cerveza", snacks: "snack" };
export const tipoDeCategoria = (c) => c.tipo || TIPO_ANTIGUO[sinAcentos(c.nombre)] || "todos";

// Plural de «Caja», «Cartón», «Pack»… para los textos del formulario
export const plural = (t = "") => (/ón$/i.test(t) ? t.replace(/ón$/i, "ones") : /z$/i.test(t) ? t.replace(/z$/i, "ces") : `${t}s`);

export const TAMANOS = ["Pequeña", "Mediana", "Grande", "Familiar"];

// Para productos antiguos que no guardaron su tipo
export const inferirTipo = (p) => {
  if (p?.tipo && TIPOS[p.tipo]) return p.tipo;
  if (["ml", "cl", "L"].includes(p?.unidadMedida) || /\d\s*(ml|cl|l)\b/i.test(p?.presentacion || "")) return "licor";
  return "otro";
};

const sinAcentos = (t = "") => String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// Clave de familia: mismo nombre y misma marca = misma familia (Fanta 500 ml, Fanta 2 L…)
export const claveFamilia = (p) => `${sinAcentos(p.marca)}|${sinAcentos(p.nombre).replace(/\s+/g, " ")}`;

// Texto que distingue una variante dentro de su familia: «Grande · 2 L»
export const etiquetaVariante = (p) => {
  const partes = [p.tamano, p.presentacion].filter(Boolean);
  if (partes.length) return partes.join(" · ");
  if (p.envase) return p.envase;
  return "Unidad";
};

// Volumen en ml para ordenar de menor a mayor
const enMl = (p) => {
  const c = Number(p.contenido) || 0;
  return p.unidadMedida === "L" ? c * 1000 : p.unidadMedida === "cl" ? c * 10 : c;
};

// Búsqueda por palabras: «fanta grande» o «fanta 2l» encuentran lo que corresponde
export const coincideBusqueda = (p, texto) => {
  const tokens = sinAcentos(texto).split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const paja = sinAcentos([p.nombre, p.marca, p.categoria, p.tamano, p.presentacion, p.envase, ...presentacionesDe(p).map(x => x.codigo)].filter(Boolean).join(" "));
  const compacta = paja.replace(/\s/g, "");
  return tokens.every(t => paja.includes(t) || compacta.includes(t));
};

// Devuelve [{clave, nombre, marca, items:[...]}] con las variantes ordenadas por tamaño
export const agruparProductos = (lista) => {
  const mapa = new Map();
  lista.forEach(p => {
    const k = claveFamilia(p);
    if (!mapa.has(k)) mapa.set(k, { clave: k, nombre: p.nombre, marca: p.marca, items: [] });
    mapa.get(k).items.push(p);
  });
  const grupos = [...mapa.values()];
  grupos.forEach(g => g.items.sort((a, b) => enMl(a) - enMl(b) || (a.presentacion || "").localeCompare(b.presentacion || "")));
  grupos.sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""));
  return grupos;
};

// ¿Este producto lleva control de stock? (los productos propios pueden no llevarlo)
export const llevaStock = (p) => p.controlaStock !== false;

// Código interno para productos sin código de barras
export const generarCodigoInterno = (existentes = []) => {
  let codigo;
  do {
    codigo = `LPM-${Date.now().toString(36).slice(-4).toUpperCase()}${Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, "0")}`;
  } while (existentes.includes(codigo));
  return codigo;
};


// ============================================================
// PRESENTACIONES: Unidad → Pack/Cajetilla → Cartón → Caja → Cajón…
// El stock siempre se guarda en la unidad más chica que el producto maneja (la «base»).
// ============================================================
export const NIVELES_ORDEN = ["Unidad", "Pack", "Cajetilla", "Bandeja", "Paquete", "Cartón", "Caja", "Cajón"];
export const esNivelPropio = (n) => !NIVELES_ORDEN.includes(n);

// Cuántos trae normalmente un nivel respecto al anterior (solo sugerencias)
const TRAE = {
  "Unidad>Pack": 6, "Unidad>Cajetilla": 20, "Unidad>Bandeja": 12, "Unidad>Paquete": 12, "Unidad>Cartón": 12, "Unidad>Caja": 12, "Unidad>Cajón": 24,
  "Pack>Caja": 4, "Pack>Cartón": 4, "Cajetilla>Cartón": 10, "Cajetilla>Caja": 50, "Bandeja>Caja": 2, "Cartón>Caja": 6, "Caja>Cajón": 4, "Cartón>Cajón": 4
};
const traeDefecto = (nombre, antes, comunes = []) => TRAE[`${antes}>${nombre}`] ?? (antes === "Unidad" && comunes[0] ? comunes[0] : 6);

const nivelVacio = (nombre, antes, comunes) => ({
  nombre, antes: antes || "", trae: antes ? String(traeDefecto(nombre, antes, comunes)) : "",
  cant: "", costo: "", precio: "", precioEditado: false, codigo: ""
});

// Ordena de menor a mayor los niveles marcados y conserva lo ya escrito
export const armarNiveles = (nombres, actuales = [], comunes = []) => {
  // Los nombres conocidos tienen lugar fijo; los propios (ej. "Bolsa") usan el rank que la persona les dio (por defecto, al final)
  const rango = (n) => (NIVELES_ORDEN.includes(n) ? NIVELES_ORDEN.indexOf(n) : (actuales.find(x => x.nombre === n)?.rank ?? 99));
  const ordenados = [...new Set(nombres)].sort((a, b) => rango(a) - rango(b));
  return ordenados.map((nombre, i) => {
    const antes = i === 0 ? "" : ordenados[i - 1];
    const previo = actuales.find(n => n.nombre === nombre);
    if (!previo) return nivelVacio(nombre, antes, comunes);
    return previo.antes === antes ? previo : { ...previo, antes, trae: antes ? String(traeDefecto(nombre, antes, comunes)) : "" };
  });
};

// Cuántas unidades base vale cada nivel: [1, 20, 200]
export const factoresDe = (niveles) => {
  const f = [];
  niveles.forEach((n, i) => f.push(i === 0 ? 1 : f[i - 1] * Math.max(1, parseInt(n.trae) || 1)));
  return f;
};

// Presentaciones de un producto guardado (los productos antiguos solo tenían unidad y caja)
export const presentacionesDe = (p) => {
  if (Array.isArray(p.presentaciones) && p.presentaciones.length) return p.presentaciones;
  const base = { nombre: "Unidad", factor: 1, trae: 0, costo: Number(p.costoUnitario) || 0, precio: Number(p.precioVenta) || 0, codigo: p.codigoBarras || "" };
  const upp = Number(p.unidadesPaquete) || 1;
  if (upp > 1) return [base, { nombre: p.tipoPaquete || "Caja", factor: upp, trae: upp, costo: Number(p.costoPaquete) || 0, precio: Number(p.precioCaja) || 0, codigo: p.codigoCaja || "" }];
  return [base];
};

// Reparte un stock en niveles, de mayor a menor: 53 unidades → 0 cartones, 2 cajetillas, 13 unidades
export const descomponerStock = (stock, factores) => {
  let resto = Math.max(0, Math.round(Number(stock) || 0));
  const cants = factores.map(() => 0);
  for (let i = factores.length - 1; i >= 0; i--) { cants[i] = Math.floor(resto / factores[i]); resto -= cants[i] * factores[i]; }
  return cants;
};

// Costo por unidad base y precios sugeridos a partir de lo escrito en el formulario.
// - Creando: el costo es el promedio de lo que pagaste (cantidad × costo de cada nivel).
// - Editando: se toma el costo del nivel más grande, sin mover por cambiar el stock.
export const recalcularNiveles = (f, editando = false) => {
  const fs = factoresDe(f.niveles);
  let gasto = 0, unidades = 0, mejor = 0, mejorF = 0;
  f.niveles.forEach((n, i) => {
    const c = parseFloat(n.costo) || 0, q = parseFloat(n.cant) || 0;
    if (c > 0) {
      if (fs[i] >= mejorF) { mejorF = fs[i]; mejor = c / fs[i]; }
      if (q > 0) { gasto += q * c; unidades += q * fs[i]; }
    }
  });
  const costoBase = !editando && unidades > 0 ? gasto / unidades : mejor;
  const margen = parseFloat(f.margen) || 0;
  // Sin costos: si solo se puso el precio de una presentación (p. ej. la caja), las menores se sugieren dividiéndolo
  let refF = 0, refP = 0;
  f.niveles.forEach((n, i) => { const p = parseFloat(n.precio) || 0; if (n.precioEditado && !n.noVende && p > 0 && fs[i] >= refF) { refF = fs[i]; refP = p; } });
  const niveles = f.niveles.map((n, i) => {
    if (n.precioEditado || n.noVende) return n;
    const c = (parseFloat(n.costo) || 0) > 0 ? parseFloat(n.costo) : costoBase * fs[i];
    if (c > 0) return { ...n, precio: Math.ceil(c * (1 + margen / 100)).toFixed(2) };
    if (refP > 0 && fs[i] < refF) return { ...n, precio: (Math.ceil((refP / refF) * fs[i] * 2) / 2).toFixed(2) };
    return { ...n, precio: "" };
  });
  return { ...f, niveles, costoUnitario: costoBase.toFixed(2) };
};

export const nombreUnidades = (nivel) => (nivel === "Unidad" ? "unidades" : plural(nivel).toLowerCase());
