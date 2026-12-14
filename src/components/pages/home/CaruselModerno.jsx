import React, { useState } from "react";
import "./CaruselModerno.css";
import { FiChevronLeft, FiChevronRight } from "react-icons/fi";

const tragos = [
  {
    id: 1,
    nombre: "Ron Zacapa Centenario 23",
    tipo: "Ron Premium Añejo",
    imagen: "https://images.unsplash.com/photo-1614316654456-5593c66f7f02?q=80&w=600",
  },
  {
    id: 2,
    nombre: "Johnnie Walker Blue Label",
    tipo: "Whisky Escocés Blended",
    imagen: "https://images.unsplash.com/photo-1569529465841-dfecdab7503a?q=80&w=600",
  },
  {
    id: 3,
    nombre: "Don Julio 1942",
    tipo: "Tequila Añejo 100% Agave",
    imagen: "https://images.unsplash.com/photo-1516535794938-6063878f08cc?q=80&w=600",
  },
  {
    id: 4,
    nombre: "The Macallan 18 Years",
    tipo: "Single Malt Scotch Whisky",
    imagen: "https://images.unsplash.com/photo-1527068589345-b736a7de9cc2?q=80&w=600",
  },
  {
    id: 5,
    nombre: "Hendrick's Lunar",
    tipo: "Ginebra Botánica",
    imagen: "https://images.unsplash.com/photo-1609951651556-5334e2706168?q=80&w=600",
  }
];

const CaruselModerno = () => {
  const [currentIndex, setCurrentIndex] = useState(2); // Empezamos con el del medio (índice 2)

  const nextSlide = () => {
    setCurrentIndex((prevIndex) => (prevIndex + 1) % tragos.length);
  };

  const prevSlide = () => {
    setCurrentIndex((prevIndex) => (prevIndex - 1 + tragos.length) % tragos.length);
  };

  const goToSlide = (index) => {
    setCurrentIndex(index);
  };

  return (
    <div className="carousel-wrapper">
      <div className="carousel-container">
        
        {/* Botón Izquierda */}
        <button className="carousel-btn left-btn" onClick={prevSlide}>
          <FiChevronLeft />
        </button>

        {/* Pista del carrusel */}
        <div className="carousel-track">
          {tragos.map((trago, index) => {
            // Lógica para determinar la posición de cada tarjeta respecto a la activa
            let positionClass = "hidden";
            
            if (index === currentIndex) {
              positionClass = "active";
            } else if (index === (currentIndex - 1 + tragos.length) % tragos.length) {
              positionClass = "prev";
            } else if (index === (currentIndex + 1) % tragos.length) {
              positionClass = "next";
            } else if (index === (currentIndex - 2 + tragos.length) % tragos.length) {
              positionClass = "prev-prev";
            } else if (index === (currentIndex + 2) % tragos.length) {
              positionClass = "next-next";
            }

            return (
              <div key={trago.id} className={`carousel-card ${positionClass}`}>
                <div className="card-img-container">
                  <img src={trago.imagen} alt={trago.nombre} />
                  {/* Etiqueta opcional para darle un toque premium */}
                  <span className="card-badge">Reserva</span>
                </div>
                <div className="card-body">
                  <h3>{trago.nombre}</h3>
                  <p>{trago.tipo}</p>
                  <button className="btn-card-cyan">Ver Detalles</button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Botón Derecha */}
        <button className="carousel-btn right-btn" onClick={nextSlide}>
          <FiChevronRight />
        </button>

      </div>

      {/* Puntos de navegación (Dots) abajo */}
      <div className="carousel-dots">
        {tragos.map((_, index) => (
          <div
            key={index}
            className={`dot ${index === currentIndex ? "active-dot" : ""}`}
            onClick={() => goToSlide(index)}
          ></div>
        ))}
      </div>
    </div>
  );
};

export default CaruselModerno;