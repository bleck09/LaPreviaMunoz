import React, { useState, useEffect, useRef } from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { FiMenu, FiX, FiLogIn, FiMapPin, FiClock, FiPhone, FiArrowRight, FiExternalLink } from "react-icons/fi";
import { FaWhatsapp, FaFacebookF, FaInstagram, FaTiktok } from "react-icons/fa";
import { MdWineBar, MdOutlineLiquor, MdSportsBar, MdCelebration, MdOutlineInventory2, MdOutlineLocalOffer, MdOutlineSupportAgent } from "react-icons/md";
import logo from "../../../assets/logo.svg";
import { NEGOCIO } from "../../../constants/negocio";
import "./Landing.css";

const icono = `${import.meta.env.BASE_URL}favicon.svg`;

// Aparece suavemente la primera vez que entra en pantalla
const Reveal = ({ children, className = "", retraso = 0 }) => {
  const ref = useRef(null);
  const [visto, setVisto] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) {
      setVisto(true);
      return;
    }
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setVisto(true);
        obs.disconnect();
      }
    }, { threshold: 0.15 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div ref={ref} className={`reveal ${visto ? "visto" : ""} ${className}`} style={{ transitionDelay: `${retraso}ms` }}>
      {children}
    </div>
  );
};
Reveal.propTypes = {
  children: PropTypes.node,
  className: PropTypes.string,
  retraso: PropTypes.number
};

const CATEGORIAS = [
  { icono: <MdWineBar />, titulo: "Vinos", texto: "Tintos, blancos y espumantes para la mesa o para brindar.", color: "#ff4fa3" },
  { icono: <MdOutlineLiquor />, titulo: "Licores", texto: "Ron, whisky, singani, vodka y más para armar tu previa.", color: "#ffd23f" },
  { icono: <MdSportsBar />, titulo: "Cervezas", texto: "En lata y botella, por unidad o por caja para compartir.", color: "#39ff88" },
  { icono: <MdCelebration />, titulo: "Ambiente", texto: "Ponle la buena onda a tu reunión, de principio a fin.", color: "#00e5ff" }
];

const VENTAJAS = [
  { icono: <MdOutlineInventory2 />, titulo: "Por unidad o por caja", texto: "Lleva una botella o la caja completa, con precio por mayor." },
  { icono: <MdOutlineLocalOffer />, titulo: "Para cada ocasión", texto: "Reuniones, regalos y celebraciones: tenemos opciones para todos." },
  { icono: <MdOutlineSupportAgent />, titulo: "Atención cercana", texto: "Te ayudamos a elegir lo que mejor va con tu plan." }
];

const CINTA = ["VINOS", "LICORES", "CERVEZAS", "AMBIENTE"];

const Home = () => {
  const [scrolled, setScrolled] = useState(false);
  const [menuAbierto, setMenuAbierto] = useState(false);

  useEffect(() => {
    const alScroll = () => setScrolled(window.scrollY > 24);
    alScroll();
    window.addEventListener("scroll", alScroll, { passive: true });
    return () => window.removeEventListener("scroll", alScroll);
  }, []);

  // La app usa rutas con # (HashRouter): un href="#seccion" se tomaría como otra página (404).
  // Por eso los enlaces internos se desplazan con scrollIntoView.
  const irA = (e, id) => {
    e.preventDefault();
    setMenuAbierto(false);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const n = NEGOCIO;
  const whatsappUrl = n.whatsapp
    ? `https://wa.me/${n.whatsapp}?text=${encodeURIComponent("Hola, quisiera consultar por sus productos.")}`
    : "";
  const hayContacto = Boolean(n.direccion || n.horario || n.telefono || n.mapaUrl || whatsappUrl);
  const redes = [
    { url: n.facebook, icono: <FaFacebookF />, nombre: "Facebook" },
    { url: n.instagram, icono: <FaInstagram />, nombre: "Instagram" },
    { url: n.tiktok, icono: <FaTiktok />, nombre: "TikTok" }
  ].filter(r => r.url);

  const enlaces = [
    { href: "#inicio", texto: "Inicio" },
    { href: "#categorias", texto: "Categorías" },
    { href: "#por-que", texto: "Por qué elegirnos" },
    ...(hayContacto ? [{ href: "#visitanos", texto: "Visítanos" }] : [])
  ];

  return (
    <div className="lp">
      {/* ============ ENCABEZADO ============ */}
      <header className={`lp-header ${scrolled || menuAbierto ? "con-fondo" : ""}`}>
        <div className="lp-header-in">
          <a href="#inicio" className="lp-marca" onClick={(e) => irA(e, "inicio")}>
            <img src={icono} alt="" width="38" height="38" />
            <span>LA PREVIA <b>MUÑOZ</b></span>
          </a>

          <nav className="lp-nav" aria-label="Principal">
            {enlaces.map(e => <a key={e.href} href={e.href} onClick={(ev) => irA(ev, e.href.slice(1))}>{e.texto}</a>)}
          </nav>

          <div className="lp-header-acciones">
            <Link to="/login" className="lp-ingresar"><FiLogIn /> Ingresar</Link>
            <button className="lp-hamburguesa" onClick={() => setMenuAbierto(!menuAbierto)} aria-label="Menú" aria-expanded={menuAbierto}>
              {menuAbierto ? <FiX size={24} /> : <FiMenu size={24} />}
            </button>
          </div>
        </div>

        {menuAbierto && (
          <nav className="lp-menu-movil" aria-label="Menú móvil">
            {enlaces.map(e => (
              <a key={e.href} href={e.href} onClick={(ev) => irA(ev, e.href.slice(1))}>{e.texto}</a>
            ))}
          </nav>
        )}
      </header>

      {/* ============ PORTADA ============ */}
      <section id="inicio" className="lp-hero">
        <div className="lp-orbe lp-orbe-1" />
        <div className="lp-orbe lp-orbe-2" />
        <div className="lp-orbe lp-orbe-3" />

        <div className="lp-hero-in">
          <div className="lp-hero-texto">
            <span className="lp-etiqueta">Licorería</span>
            <h1>
              Tu previa<br />
              <span className="lp-degradado">empieza aquí.</span>
            </h1>
            <p>Vinos, licores y cervezas para cada ocasión. Llévate una botella o la caja completa.</p>
            <div className="lp-hero-botones">
              <a href="#categorias" className="lp-boton lp-boton-principal" onClick={(e) => irA(e, "categorias")}>Ver categorías <FiArrowRight /></a>
              {whatsappUrl ? (
                <a href={whatsappUrl} target="_blank" rel="noreferrer" className="lp-boton lp-boton-claro"><FaWhatsapp /> Escríbenos</a>
              ) : (
                <a href="#por-que" className="lp-boton lp-boton-claro" onClick={(e) => irA(e, "por-que")}>Conócenos</a>
              )}
            </div>
          </div>

          <div className="lp-hero-visual">
            <div className="lp-letrero">
              <img src={logo} alt="Licorería La Previa Muñoz" />
            </div>
          </div>
        </div>

        <a href="#categorias" className="lp-bajar" aria-label="Bajar" onClick={(e) => irA(e, "categorias")}>
          <span />
        </a>
      </section>

      {/* ============ CINTA ============ */}
      <div className="lp-cinta" aria-hidden="true">
        <div className="lp-cinta-pista">
          {[...CINTA, ...CINTA, ...CINTA, ...CINTA].map((t, i) => (
            <span key={i}>{t} <i>✦</i></span>
          ))}
        </div>
      </div>

      {/* ============ CATEGORÍAS ============ */}
      <section id="categorias" className="lp-seccion">
        <Reveal className="lp-titulo">
          <span className="lp-etiqueta">Qué encuentras</span>
          <h2>Para <span className="lp-degradado">cada plan</span></h2>
          <p>Elige tu categoría y arma la previa perfecta.</p>
        </Reveal>

        <div className="lp-categorias">
          {CATEGORIAS.map((c, i) => (
            <Reveal key={c.titulo} retraso={i * 90}>
              <article className="lp-categoria" style={{ "--c": c.color }}>
                <div className="lp-categoria-icono">{c.icono}</div>
                <h3>{c.titulo}</h3>
                <p>{c.texto}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ============ POR QUÉ ============ */}
      <section id="por-que" className="lp-seccion lp-seccion-alt">
        <Reveal className="lp-titulo">
          <span className="lp-etiqueta">La Previa Muñoz</span>
          <h2>Por qué <span className="lp-degradado">elegirnos</span></h2>
        </Reveal>

        <div className="lp-ventajas">
          {VENTAJAS.map((v, i) => (
            <Reveal key={v.titulo} retraso={i * 90}>
              <div className="lp-ventaja">
                <div className="lp-ventaja-icono">{v.icono}</div>
                <div>
                  <h3>{v.titulo}</h3>
                  <p>{v.texto}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ============ VISÍTANOS (solo si hay datos reales) ============ */}
      {hayContacto && (
        <section id="visitanos" className="lp-seccion">
          <Reveal className="lp-titulo">
            <span className="lp-etiqueta">Estamos cerca</span>
            <h2>Visít<span className="lp-degradado">anos</span></h2>
          </Reveal>

          <Reveal>
            <div className="lp-contacto">
              {n.direccion && <div className="lp-dato"><FiMapPin /><div><b>Dirección</b><span>{n.direccion}</span></div></div>}
              {n.horario && <div className="lp-dato"><FiClock /><div><b>Horario</b><span>{n.horario}</span></div></div>}
              {n.telefono && <div className="lp-dato"><FiPhone /><div><b>Teléfono</b><a href={`tel:${n.telefono.replace(/\s/g, "")}`}>{n.telefono}</a></div></div>}
              <div className="lp-contacto-botones">
                {whatsappUrl && <a href={whatsappUrl} target="_blank" rel="noreferrer" className="lp-boton lp-boton-wsp"><FaWhatsapp /> WhatsApp</a>}
                {n.mapaUrl && <a href={n.mapaUrl} target="_blank" rel="noreferrer" className="lp-boton lp-boton-claro"><FiExternalLink /> Cómo llegar</a>}
              </div>
            </div>
          </Reveal>
        </section>
      )}

      {/* ============ LLAMADO FINAL ============ */}
      <section className="lp-final">
        <Reveal>
          <h2>¿Armamos tu <span className="lp-degradado">previa?</span></h2>
          <p>Vinos, licores, cervezas y ambiente, todo en un solo lugar.</p>
          {whatsappUrl ? (
            <a href={whatsappUrl} target="_blank" rel="noreferrer" className="lp-boton lp-boton-principal"><FaWhatsapp /> Escríbenos ahora</a>
          ) : (
            <a href="#categorias" className="lp-boton lp-boton-principal" onClick={(e) => irA(e, "categorias")}>Ver categorías <FiArrowRight /></a>
          )}
        </Reveal>
      </section>

      {/* ============ PIE ============ */}
      <footer className="lp-pie">
        <div className="lp-pie-in">
          <div className="lp-pie-marca">
            <img src={icono} alt="" width="34" height="34" />
            <span>LA PREVIA <b>MUÑOZ</b></span>
          </div>
          {redes.length > 0 && (
            <div className="lp-redes">
              {redes.map(r => (
                <a key={r.nombre} href={r.url} target="_blank" rel="noreferrer" aria-label={r.nombre}>{r.icono}</a>
              ))}
            </div>
          )}
          <Link to="/login" className="lp-acceso">Acceso del personal</Link>
        </div>
        <p className="lp-legal">Venta prohibida a menores de 18 años. Consume con responsabilidad.</p>
        <p className="lp-copy">&copy; {new Date().getFullYear()} La Previa Muñoz. Todos los derechos reservados.</p>
      </footer>
    </div>
  );
};

export default Home;
