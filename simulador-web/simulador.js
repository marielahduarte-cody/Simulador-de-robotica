/* Núcleo del simulador (sin DOM): reglas, validación previa y ejecución.
   Funciona en el navegador (window.Simulador) y en Node (module.exports). */
(function (root) {
  'use strict';

  const FILAS = 5, COLUMNAS = 5;
  const INICIO = [1, 1], MODULO_POS = [1, 3], ENTREGA_POS = [3, 4];
  const OBSTACULOS = [[2, 3], [4, 2]];
  const ENERGIA_INICIAL = 8;
  const DIRECCIONES = { norte: [-1, 0], sur: [1, 0], oeste: [0, -1], este: [0, 1] };
  const FUNCIONES = ['mover', 'recoger', 'entregar'];

  const esObstaculo = (f, c) => OBSTACULOS.some((o) => o[0] === f && o[1] === c);
  const igual = (a, b) => a[0] === b[0] && a[1] === b[1];
  const txt = (p) => `(${p[0]}, ${p[1]})`;

  function estadoInicial() {
    return { posicion: INICIO.slice(), energia: ENERGIA_INICIAL, modulo: 'disponible', registro: [] };
  }

  /* ---------- Validación previa de TODO el código (antes de mover el robot) ---------- */
  function quitarComentario(linea) {
    let comilla = null;
    for (let i = 0; i < linea.length; i++) {
      const ch = linea[i];
      if (comilla) { if (ch === comilla) comilla = null; }
      else if (ch === '"' || ch === "'") comilla = ch;
      else if (ch === '#') return linea.slice(0, i);
    }
    return linea;
  }

  function fallo(linea, mensaje) { return { ok: false, linea, mensaje }; }

  function validar(codigo) {
    const lineas = String(codigo).replace(/\r\n?/g, '\n').split('\n');
    const instrucciones = [];
    for (let i = 0; i < lineas.length; i++) {
      const n = i + 1;
      const crudo = lineas[i];
      const sinComentario = quitarComentario(crudo);
      const texto = sinComentario.trim();
      if (texto === '') continue;
      if (/^\s/.test(sinComentario)) return fallo(n, 'sangría inesperada');
      if (texto.includes(';')) return fallo(n, 'escribe una sola instrucción por línea');

      const m = texto.match(/^([A-Za-z_]\w*)\s*\((.*)\)$/);
      if (!m) {
        if (/^[A-Za-z_]\w*\s*\(/.test(texto)) return fallo(n, 'paréntesis sin cerrar o texto después del paréntesis');
        return fallo(n, 'solo se permiten llamadas a mover(), recoger() y entregar()');
      }
      const nombre = m[1];
      const arg = m[2].trim();
      if (!FUNCIONES.includes(nombre)) return fallo(n, `instrucción desconocida «${nombre}»`);

      if (nombre === 'mover') {
        if (arg === '') return fallo(n, 'mover() requiere exactamente 1 argumento');
        if (/^[A-Za-z_]\w*\s*=(?!=)/.test(arg)) return fallo(n, 'no se aceptan argumentos con nombre');
        const lit = arg.match(/^(["'])(.*)\1$/);
        if (!lit) {
          if (arg.includes(',')) return fallo(n, 'mover() requiere exactamente 1 argumento');
          return fallo(n, 'el argumento de mover() debe ser un texto entre comillas, por ejemplo "este"');
        }
        if (!Object.prototype.hasOwnProperty.call(DIRECCIONES, lit[2])) {
          return fallo(n, `dirección desconocida "${lit[2]}" (usa norte, sur, este u oeste)`);
        }
        instrucciones.push({ linea: n, accion: 'mover', arg: lit[2] });
      } else {
        if (arg !== '') return fallo(n, `${nombre}() no recibe argumentos`);
        instrucciones.push({ linea: n, accion: nombre, arg: null });
      }
    }
    return { ok: true, instrucciones };
  }

  /* ---------- Acciones: validan ANTES de modificar el estado ---------- */
  function aplicar(estado, ins) {
    if (ins.accion === 'mover') {
      if (estado.energia <= 0) return 'falta de energía';
      const d = DIRECCIONES[ins.arg];
      const nueva = [estado.posicion[0] + d[0], estado.posicion[1] + d[1]];
      if (nueva[0] < 1 || nueva[0] > FILAS || nueva[1] < 1 || nueva[1] > COLUMNAS) return 'salida del mapa';
      if (esObstaculo(nueva[0], nueva[1])) return `hay un obstáculo en ${txt(nueva)}`;
      estado.posicion = nueva;
      estado.energia -= 1;
      estado.registro.push(`mover("${ins.arg}") → ${txt(nueva)}  · energía ${estado.energia}`);
      return null;
    }
    if (ins.accion === 'recoger') {
      if (!igual(estado.posicion, MODULO_POS)) return `el módulo está en ${txt(MODULO_POS)} y el robot en ${txt(estado.posicion)}`;
      if (estado.modulo !== 'disponible') return 'el módulo no está disponible';
      estado.modulo = 'a bordo';
      estado.registro.push('recoger() → módulo a bordo');
      return null;
    }
    // entregar
    if (!igual(estado.posicion, ENTREGA_POS)) return `la zona de entrega es ${txt(ENTREGA_POS)} y el robot está en ${txt(estado.posicion)}`;
    if (estado.modulo !== 'a bordo') return 'el robot no lleva el módulo a bordo';
    estado.modulo = 'entregado';
    estado.registro.push('entregar() → módulo entregado');
    return null;
  }

  /* ---------- Simulación paso a paso ---------- */
  function crearSimulacion(codigo) {
    const v = validar(codigo);
    const estado = estadoInicial();
    if (!v.ok) {
      return {
        instrucciones: [], indice: 0, estado, resultado: 'rechazado', linea: v.linea,
        mensaje: `Código rechazado. Línea ${v.linea}: ${v.mensaje}. No se ejecutó ninguna acción.`
      };
    }
    return { instrucciones: v.instrucciones, indice: 0, estado, resultado: null, linea: null, mensaje: '' };
  }

  function incompleta(sim) {
    sim.resultado = 'incompleta';
    sim.mensaje = 'Misión incompleta: el programa terminó antes de entregar el módulo.';
  }

  function paso(sim) {
    if (sim.resultado) return sim;
    if (sim.indice >= sim.instrucciones.length) { incompleta(sim); return sim; }
    const ins = sim.instrucciones[sim.indice];
    sim.linea = ins.linea;
    const motivo = aplicar(sim.estado, ins);
    if (motivo) {
      sim.resultado = 'error';
      sim.mensaje = `Misión detenida por error en la línea ${ins.linea}: ${motivo}.`;
      return sim;
    }
    sim.indice++;
    if (sim.estado.modulo === 'entregado') {
      sim.resultado = 'completada';
      sim.mensaje = 'Misión completada: el módulo fue entregado en la zona de ensamblaje.';
    } else if (sim.indice >= sim.instrucciones.length) {
      incompleta(sim);
    }
    return sim;
  }

  function ejecutar(codigo) {
    const sim = crearSimulacion(codigo);
    if (!sim.resultado && sim.instrucciones.length === 0) incompleta(sim);
    while (!sim.resultado) paso(sim);
    return sim;
  }

  /* ---------- Los 6 casos de prueba de la guía ---------- */
  const E = 'mover("este")', O = 'mover("oeste")', S = 'mover("sur")';
  const CASOS = [
    { id: 'exito', titulo: '1. Entrega exitosa', codigo: [E, E, 'recoger()', E, S, S, 'entregar()'],
      esperado: 'Misión completada en (3, 4), con 3 unidades de energía y el módulo entregado.',
      chequeo: { resultado: 'completada', posicion: [3, 4], energia: 3, modulo: 'entregado' } },
    { id: 'obstaculo', titulo: '2. Choque con obstáculo', codigo: [E, E, 'recoger()', S],
      esperado: 'Misión detenida en la línea 4. Hay un obstáculo en (2, 3). El robot permanece en (1, 3) con 6 unidades de energía y el módulo a bordo.',
      chequeo: { resultado: 'error', posicion: [1, 3], energia: 6, modulo: 'a bordo', linea: 4 } },
    { id: 'limite', titulo: '3. Salida del mapa', codigo: ['mover("norte")'],
      esperado: 'Misión detenida en la línea 1 por salida del mapa. El robot permanece en (1, 1) con 8 unidades de energía y el módulo sigue disponible.',
      chequeo: { resultado: 'error', posicion: [1, 1], energia: 8, modulo: 'disponible', linea: 1 } },
    { id: 'carga', titulo: '4. Entrega sin carga', codigo: [E, E, E, S, S, 'entregar()'],
      esperado: 'Misión detenida en la línea 6. El robot está en (3, 4), con 3 unidades de energía y sin el módulo a bordo.',
      chequeo: { resultado: 'error', posicion: [3, 4], energia: 3, modulo: 'disponible', linea: 6 } },
    { id: 'energia', titulo: '5. Energía agotada', codigo: [E, O, E, O, E, O, E, O, E],
      esperado: 'Misión detenida en la línea 9 por falta de energía. El robot permanece en (1, 1), con 0 unidades de energía y el módulo disponible.',
      chequeo: { resultado: 'error', posicion: [1, 1], energia: 0, modulo: 'disponible', linea: 9 } },
    { id: 'codigo', titulo: '6. Instrucción desconocida', codigo: [E, 'volar()'],
      esperado: 'Código rechazado en la línea 2 por una instrucción desconocida. No se ejecuta ninguna acción. El robot conserva el estado inicial.',
      chequeo: { resultado: 'rechazado', posicion: [1, 1], energia: 8, modulo: 'disponible', linea: 2 } }
  ];

  function cumple(sim, chequeo) {
    const e = sim.estado;
    return sim.resultado === chequeo.resultado &&
      igual(e.posicion, chequeo.posicion) &&
      e.energia === chequeo.energia &&
      e.modulo === chequeo.modulo &&
      (chequeo.linea == null || sim.linea === chequeo.linea);
  }

  const API = {
    FILAS, COLUMNAS, INICIO, MODULO_POS, ENTREGA_POS, OBSTACULOS, ENERGIA_INICIAL,
    estadoInicial, validar, aplicar, crearSimulacion, paso, ejecutar, CASOS, cumple
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.Simulador = API;
})(typeof window !== 'undefined' ? window : globalThis);
