import React, { useState, useEffect } from "react";
import "./Home.css";
import { Link } from "react-router-dom";
import CarruselModerno from './CaruselModerno';
// Iconos de React Icons
import { FiLogIn, FiShield, FiTruck, FiStar, FiMapPin, FiPhone, FiMail } from "react-icons/fi";
import { MdOutlineLiquor, MdLocalBar, MdWineBar } from "react-icons/md";
import { FaFacebookF, FaWhatsapp, FaTiktok, FaInstagram } from "react-icons/fa";

const Home = () => {
  const [scrolled, setScrolled] = useState(false);

  // Efecto para cambiar el fondo del Navbar al hacer scroll
  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <div className="landing-page-cyan">
      
      {/* ================= 1. NAVBAR FUNCIONAL Y DIVIDIDO ================= */}
      <nav className={`navbar-split ${scrolled ? "scrolled" : ""}`}>
        
        {/* Enlaces Izquierda */}
        <div className="nav-side nav-left">
          <a href="#inicio">INICIO</a>
          <a href="#catalogo">CATÁLOGO</a>
        </div>

        {/* Centro - Logo */}
        <div className="nav-center-logo">
          <span className="logo-est">EST. 2024</span>
          <h1 className="logo-main">LA PREVIA MUÑOZ</h1>
          <span className="logo-sub">LICORERÍA PREMIUM</span>
        </div>

        {/* Enlaces Derecha y Login */}
        <div className="nav-side nav-right">
          <a href="#nosotros">NOSOTROS</a>
          <a href="#contacto">CONTACTO</a>
          
          <Link to="/login" className="login-link-cyan">
            LOGIN <FiLogIn className="login-icon" />
          </Link>
        </div>
      </nav>

      {/* ================= 2. SECCIÓN INICIO ================= */}
      <section id="inicio" className="hero-section">
        <div className="hero-content">
          <h2 className="hero-title">El Arte de <span>Degustar</span></h2>
          <p className="hero-subtitle">
            Descubre nuestra selección curada de destilados, reservas exclusivas y rones de clase mundial.
          </p>
          <div className="hero-actions">
            <a href="#catalogo" className="btn-cyan-glow">Explorar Colección</a>
            <a href="#nosotros" className="btn-outline-glass">Saber Más</a>
          </div>
        </div>
      </section>

      <CarruselModerno/>

      {/* ================= 3. SECCIÓN CATÁLOGO ================= */}
      <section id="catalogo" className="catalogo-section">
        <div className="section-header">
          <h2>Nuestro <span>Catálogo</span></h2>
          <p>Las mejores etiquetas seleccionadas para paladares exigentes.</p>
        </div>
        
        <div className="categories-grid">
          <div className="category-card">
            <MdOutlineLiquor className="cat-icon" />
            <h3>Rones de Reserva</h3>
            <p>Añejados a la perfección, ediciones limitadas y soleras.</p>
          </div>
          <div className="category-card">
            <MdLocalBar className="cat-icon" />
            <h3>Destilados Premium</h3>
            <p>Whiskys de malta, ginebras botánicas y vodkas puros.</p>
          </div>
          <div className="category-card">
            <MdWineBar className="cat-icon" />
            <h3>Vinos y Espumantes</h3>
            <p>Acompaña tus celebraciones con las mejores cepas.</p>
          </div>
        </div>
      </section>

      {/* ================= 4. SECCIÓN NOSOTROS ================= */}
      <section id="nosotros" className="nosotros-section">
        <div className="nosotros-content">
          <h2>Sobre <span>Nosotros</span></h2>
          <p>
            En <strong>La Previa Muñoz</strong>, entendemos que una buena bebida es más que un simple trago; 
            es el centro de las mejores conversaciones y momentos inolvidables. 
          </p>
          <p>
            Comenzamos con la visión de traer la exclusividad de las mejores cavas internacionales 
            directamente a tus manos. Nuestro equipo de expertos cata y aprueba rigurosamente cada 
            botella que ingresa a nuestro inventario, asegurando que solo obtengas calidad superior 
            y autenticidad garantizada.
          </p>
          <div className="nosotros-features">
            <div className="feature"><FiShield /> 100% Original</div>
            <div className="feature"><FiTruck /> Envíos Seguros</div>
            <div className="feature"><FiStar /> Calidad Premium</div>
          </div>
        </div>
        <div className="nosotros-image">
          <div className="image-placeholder"></div>
        </div>
      </section>

      {/* ================= 5. SECCIÓN CONTACTO Y FOOTER ================= */}
      <footer id="contacto" className="contacto-section">
        <div className="contacto-container">
          
          <div className="contacto-info">
            <h2>Contacta con <span>Nosotros</span></h2>
            <p>¿Tienes dudas sobre algún destilado o evento especial? Escríbenos.</p>
            <ul className="info-list">
              <li><FiMapPin className="contact-icon" /> Dirección: Av. Principal, Cochabamba, Bolivia</li>
              <li><FiPhone className="contact-icon" /> Teléfono: +591 70000000</li>
              <li><FiMail className="contact-icon" /> Email: ventas@lacasadelron.com</li>
            </ul>
          </div>

          <div className="contacto-social">
            <h3>Nuestras Redes Sociales</h3>
            <p>Síguenos para enterarte de nuevas llegadas y promociones.</p>
            <div className="social-links-grid">
              <a href="https://wa.me/59170000000" target="_blank" rel="noreferrer" className="social-btn whatsapp">
                <FaWhatsapp /> WhatsApp
              </a>
              <a href="https://facebook.com" target="_blank" rel="noreferrer" className="social-btn facebook">
                <FaFacebookF /> Facebook
              </a>
              <a href="https://tiktok.com" target="_blank" rel="noreferrer" className="social-btn tiktok">
                <FaTiktok /> TikTok
              </a>
              <a href="https://instagram.com" target="_blank" rel="noreferrer" className="social-btn instagram">
                <FaInstagram /> Instagram
              </a>
            </div>
          </div>

        </div>
        <div className="footer-bottom">
          <p>&copy; {new Date().getFullYear()} La Previa Muñoz. Todos los derechos reservados.</p>
        </div>
      </footer>

    </div>
  );
};

export default Home;