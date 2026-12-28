/* Datos de ejemplo (ficticios) para el modo demo del calendario comercial. */
window.DEMO_COM = {
  salas: {
    nombre: 'Salas', capacidad: 6,
    categorias: [
      { nombre: 'Accesorios', puntos: 0.2, maxDia: 0 }, { nombre: 'Refacción', puntos: 2, maxDia: 3 }, { nombre: 'Sala Pequeña', puntos: 1, maxDia: 6 },
      { nombre: 'Sala Mediana', puntos: 1.5, maxDia: 4 }, { nombre: 'Sala Grande', puntos: 2, maxDia: 3 },
    ],
    muestras: [
      ['Sala Grande', 'Sala en L Milán', 1, 'Cliente Demo Rojas', 'Asesor Uno'], ['Sala Mediana', 'Sofá 2 puestos', 1, 'Cliente Demo Pérez', 'Asesor Dos'],
      ['Sala Pequeña', 'Poltrona reclinable', 2, 'Cliente Demo Gómez', 'Asesor Uno'], ['Refacción', 'Retapizado sofá', 1, 'Cliente Demo Díaz', 'Asesor Tres'],
      ['Accesorios', 'Cojines decorativos', 4, 'Cliente Demo Rojas', 'Asesor Uno'],
    ],
  },
  colchones: {
    nombre: 'Colchones', capacidad: 50,
    categorias: [
      { nombre: 'Supermax', puntos: 6, maxDia: 8 }, { nombre: 'Americano', puntos: 7, maxDia: 7 }, { nombre: 'Especiales', puntos: 6, maxDia: 8 },
      { nombre: 'Sencillos dos vueltas', puntos: 1, maxDia: 50 }, { nombre: 'Medianos cuatro vueltas', puntos: 4, maxDia: 13 },
    ],
    muestras: [
      ['Medianos cuatro vueltas', 'Colchón resortado 140x190', 2, 'Cliente Demo Castro', 'Asesor Dos'], ['Sencillos dos vueltas', 'Topper 120x190', 6, 'Distribuidor Demo', 'Asesor Tres'],
      ['Supermax', 'Colchón Super Max 160x190', 1, 'Cliente Demo Ruiz', 'Asesor Uno'], ['Especiales', 'Colchón medida especial', 1, 'Cliente Demo León', 'Asesor Dos'],
    ],
  },
  basecamas: {
    nombre: 'Base camas', capacidad: 10,
    categorias: [
      { nombre: 'Accesorios', puntos: 0.2, maxDia: 0 }, { nombre: 'Basecama Nube', puntos: 5, maxDia: 2 }, { nombre: 'Basecama Nido', puntos: 2.5, maxDia: 4 },
      { nombre: 'Basecama Cajón', puntos: 3.5, maxDia: 3 }, { nombre: 'Cabecero Especial', puntos: 10, maxDia: 1 }, { nombre: 'Cabeceros Piezas', puntos: 5, maxDia: 2 },
      { nombre: 'Cabeceros Deko', puntos: 1.5, maxDia: 7 }, { nombre: 'Basecamas Deko', puntos: 1, maxDia: 10 },
    ],
    muestras: [
      ['Basecamas Deko', 'Combo 1.40 base', 1, 'Cliente Demo Vega', 'Asesor Uno'], ['Cabeceros Piezas', 'Espaldar bananeado 140', 1, 'Cliente Demo Vega', 'Asesor Uno'],
      ['Basecama Nube', 'Cama Nube 120x190', 1, 'Cliente Demo Mora', 'Asesor Dos'], ['Basecama Nido', 'Cama Nido 100x190', 1, 'Cliente Demo Soto', 'Asesor Tres'],
    ],
  },
  espumas: {
    nombre: 'Espumas', capacidad: 50,
    categorias: [
      { nombre: 'Bloques', puntos: 5, maxDia: 10 }, { nombre: 'Láminas', puntos: 0.1, maxDia: 500 },
      { nombre: 'Retal', puntos: 0.01, maxDia: 0 }, { nombre: 'Espuma para producto', puntos: 1, maxDia: 50 },
    ],
    muestras: [
      ['Láminas', 'Lámina D15 100x200x1,8', 120, 'Cliente Demo Pardo', 'Asesor Uno'], ['Bloques', 'Bloque D23 140x190', 2, 'Cliente Demo Interno', 'Asesor Dos'],
      ['Láminas', 'Lámina D26 140x190x4', 30, 'Cliente Demo Gil', 'Asesor Tres'], ['Espuma para producto', 'Espuma sala Kioto', 1, 'Cliente Demo Rey', 'Asesor Uno'],
    ],
  },
};
