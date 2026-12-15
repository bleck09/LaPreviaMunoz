import { LuWine, LuBeer, LuCupSoda, LuCigarette, LuCandy, LuSparkles } from "react-icons/lu";

// Tipos de producto, nombres de variantes y agrupación por familia (Fanta → 500 ml, 2 L…)

// Cada tipo decide qué campos del formulario aparecen y con qué valores por defecto.
export const TIPOS = {
  licor: {
    etiqueta: "Licor / Vino", Icono: LuWine, ejemplo: "whisky, ron, singani, vino",
    medida: "volumen", unidad: "ml", envases: ["Botella", "Botellín", "Garrafa", "Tetra Pak", "Lata", "Otro"], envase: "Botella",
    paquetes: ["Caja", "Pack"], paquete: "Caja", comunes: [6, 12], categoria: "",
    tamanos: false, ejemploNombre: "Ej. Abuelo Añejo"
  },
  cerveza: {
    etiqueta: "Cerveza", Icono: LuBeer, ejemplo: "Paceña, Huari, Corona",
    medida: "volumen", unidad: "ml", envases: ["Botella", "Lata", "Botellín", "Barril", "Otro"], envase: "Botella",
    paquetes: ["Caja", "Cartón", "Bandeja", "Pack"], paquete: "Caja", comunes: [12, 6, 24], categoria: "",
    tamanos: true, ejemploNombre: "Ej. Paceña"
  },
  sinalcohol: {
    etiqueta: "Sin alcohol", Icono: LuCupSoda, ejemplo: "Coca, Fanta, agua, jugo",
    medida: "volumen", unidad: "ml", envases: ["Botella", "Lata", "Botellín", "Garrafón", "Tetra Pak", "Bolsa", "Otro"], envase: "Botella",
    paquetes: ["Caja", "Pack", "Bandeja", "Paquete"], paquete: "Pack", comunes: [6, 12, 24], categoria: "",
    tamanos: true, ejemploNombre: "Ej. Fanta"
  },
  cigarro: {
    etiqueta: "Cigarros", Icono: LuCigarette, ejemplo: "cajetillas y cartones",
    medida: "ninguna", unidad: "", envases: [], envase: "", unidadPlural: "cajetillas",
    paquetes: ["Cartón", "Caja"], paquete: "Cartón", comunes: [10, 20], categoria: "",
    tamanos: false, categoriaAuto: "Cigarros", ejemploNombre: "Ej. Marlboro",
    ayudaPaquete: "La unidad es la cajetilla; un cartón trae 10. Para vender cigarros sueltos, crea otro producto «cigarro suelto»."
  },
  snack: {
    etiqueta: "Snacks / Dulces", Icono: LuCandy, ejemplo: "papas, chicles, galletas",
    medida: "opcional", unidad: "g", envases: ["Bolsa", "Paquete", "Caja", "Lata", "Otro"], envase: "",
    paquetes: ["Caja", "Paquete", "Bolsa"], paquete: "Caja", comunes: [6, 12, 24], categoria: "",
    tamanos: false, ejemploNombre: "Ej. Papas Lays"
  },
  otro: {
    etiqueta: "Otro / Propio", Icono: LuSparkles, ejemplo: "trago preparado, combo, hielo",
    medida: "ninguna", unidad: "", envases: [], envase: "",
    paquetes: ["Caja", "Pack", "Paquete"], paquete: "Caja", comunes: [1, 6, 12], categoria: "Otros",
    tamanos: false, ejemploNombre: "Ej. Trago de la casa", sinStockPorDefecto: true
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
  const paja = sinAcentos([p.nombre, p.marca, p.categoria, p.tamano, p.presentacion, p.envase, p.codigoBarras, p.codigoCaja].filter(Boolean).join(" "));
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
