/* Interfaz del simulador: editor, tablero animado, registro y casos de prueba. */
(function () {
  'use strict';
  const Sim = window.Simulador;
  const $ = (s) => document.querySelector(s);

  const editor = $('#editor'), gutter = $('#gutter'), tablero = $('#tablero'), robotEl = $('#robot');
  const btnModoInstrucciones = $('#modoInstrucciones'), btnModoPython = $('#modoPython');
  let modo = 'instrucciones';
  const banner = $('#banner'), registro = $('#registro');
  const btnEjecutar = $('#btnEjecutar'), btnPaso = $('#btnPaso');

  let sim = null;      // simulación en curso (null = estado inicial)
  let timer = null;    // temporizador de la ejecución animada
  let lineaError = null;

  /* ---------- Construcción del tablero ---------- */
  const celdas = {};
  for (let f = 1; f <= Sim.FILAS; f++) {
    for (let c = 1; c <= Sim.COLUMNAS; c++) {
      const d = document.createElement('div');
      d.className = 'celda';
      d.innerHTML = '<span class="ico"></span><span class="etq"></span>';
      if (Sim.OBSTACULOS.some((o) => o[0] === f && o[1] === c)) {
        d.classList.add('obstaculo');
        d.querySelector('.ico').textContent = '☄️';
        d.querySelector('.etq').textContent = 'obstáculo';
      }
      if (f === Sim.MODULO_POS[0] && c === Sim.MODULO_POS[1]) {
        d.classList.add('origen');
        d.querySelector('.etq').textContent = 'módulo';
      }
      if (f === Sim.ENTREGA_POS[0] && c === Sim.ENTREGA_POS[1]) {
        d.classList.add('destino');
        d.querySelector('.ico').textContent = '🛰️';
        d.querySelector('.etq').textContent = 'entrega';
      }
      celdas[f + ',' + c] = d;
      tablero.insertBefore(d, robotEl);
    }
  }
  for (let i = 1; i <= 5; i++) {
    $('#etqCol').insertAdjacentHTML('beforeend', `<span>${i}</span>`);
    $('#etqFila').insertAdjacentHTML('beforeend', `<span>${i}</span>`);
  }
  const energiaEl = $('#energia');
  for (let i = 0; i < Sim.ENERGIA_INICIAL; i++) energiaEl.appendChild(document.createElement('span'));

  /* ---------- Editor: números de línea ---------- */
  function pintarGutter(activa) {
    const n = Math.max(editor.value.split('\n').length, 1);
    let html = '';
    for (let i = 1; i <= n; i++) {
      const cls = i === lineaError ? 'error' : i === activa ? 'activa' : '';
      html += `<div class="${cls}">${i}</div>`;
    }
    gutter.innerHTML = html;
    gutter.scrollTop = editor.scrollTop;
  }
  editor.addEventListener('scroll', () => { gutter.scrollTop = editor.scrollTop; });
  editor.addEventListener('input', () => { detener(); sim = null; lineaError = null; render(); });

  // En modo SPIKE se conserva el Python real en el editor. El tablero es una
  // simulación didáctica 2D: reconoce los hitos de la misión indicados por los
  // sensores y los convierte en acciones equivalentes del mapa.
  function codigoParaSimular() {
    if (modo !== 'python') return editor.value;
    const codigo = editor.value;
    const tieneFuncionesSPIKE = /async\s+def\s+avanzar_hasta_contacto\s*\(/.test(codigo) &&
      /async\s+def\s+avanzar_hasta_color\s*\(/.test(codigo) &&
      /async\s+def\s+main\s*\(/.test(codigo);
    if (!tieneFuncionesSPIKE) return '';
    const main = codigo.split(/async\s+def\s+main\s*\(\)\s*:/)[1] || '';
    const contactos = (main.match(/await\s+avanzar_hasta_contacto\s*\(\s*\)/g) || []).length;
    const colores = (main.match(/await\s+avanzar_hasta_color\s*\(\s*color\.BLUE\s*\)/g) || []).length;
    // El mapa representa una entrega de módulo: contacto = recoger y azul = entregar.
    if (contactos >= 1 && colores >= 1) return [
      'mover("este")', 'mover("este")', 'recoger()',
      'mover("este")', 'mover("sur")', 'mover("sur")', 'entregar()'
    ].join('\n');
    return '';
  }

  function cambiarModo(nuevo) {
    if (modo === nuevo) return;
    detener(); sim = null; lineaError = null; modo = nuevo;
    const python = modo === 'python';
    btnModoInstrucciones.classList.toggle('seleccionado', !python);
    btnModoPython.classList.toggle('seleccionado', python);
    btnModoInstrucciones.setAttribute('aria-pressed', String(!python));
    btnModoPython.setAttribute('aria-pressed', String(python));
    $('#paletaInstrucciones').hidden = python;
    $('#notaPython').hidden = !python;
    $('#ayudaEditor').innerHTML = python
      ? 'Código Python para LEGO SPIKE Prime. El tablero reconoce los hitos de sensores de este ejemplo y representa una misión equivalente; no ejecuta las API de SPIKE físicamente.'
      : 'Una instrucción por línea. Funciones: <code>mover("norte"|"sur"|"este"|"oeste")</code>, <code>recoger()</code>, <code>entregar()</code>. Los comentarios con <code>#</code> se ignoran.';
    editor.value = python ? CODIGO_PYTHON : CODIGO_INSTRUCCIONES;
    editor.placeholder = python ? 'from spike import PrimeHub, MotorPair' : 'mover("este")';
    render();
  }
  btnModoInstrucciones.addEventListener('click', () => cambiarModo('instrucciones'));
  btnModoPython.addEventListener('click', () => cambiarModo('python'));


  /* ---------- Render ---------- */
  function render() {
    const e = sim ? sim.estado : Sim.estadoInicial();
    robotEl.style.left = (e.posicion[1] - 1) * 20 + '%';
    robotEl.style.top = (e.posicion[0] - 1) * 20 + '%';
    robotEl.classList.toggle('con-carga', e.modulo === 'a bordo');
    celdas[Sim.MODULO_POS.join(',')].querySelector('.ico').textContent = e.modulo === 'disponible' ? '📦' : '';
    celdas[Sim.ENTREGA_POS.join(',')].querySelector('.ico').textContent = e.modulo === 'entregado' ? '✅📦' : '🛰️';

    $('#posTxt').textContent = `(${e.posicion[0]}, ${e.posicion[1]})`;
    $('#moduloTxt').textContent = e.modulo;
    $('#energiaTxt').textContent = e.energia;
    [...energiaEl.children].forEach((s, i) => s.classList.toggle('on', i < e.energia));
    energiaEl.classList.toggle('baja', e.energia <= 2);

    // Registro
    registro.innerHTML = '';
    if (e.registro.length === 0 && !(sim && (sim.resultado === 'error' || sim.resultado === 'rechazado'))) {
      registro.innerHTML = '<li class="vacio">Aún no se ha ejecutado ninguna acción.</li>';
    }
    e.registro.forEach((t) => { const li = document.createElement('li'); li.textContent = t; registro.appendChild(li); });
    if (sim && (sim.resultado === 'error' || sim.resultado === 'rechazado')) {
      const li = document.createElement('li');
      li.className = 'fallo'; li.value = e.registro.length + 1;
      li.textContent = sim.mensaje;
      registro.appendChild(li);
    }
    registro.scrollTop = registro.scrollHeight;

    // Banner de resultado
    if (!sim) { banner.className = 'banner listo'; banner.textContent = 'Listo para ejecutar.'; }
    else if (!sim.resultado) { banner.className = 'banner corriendo'; banner.textContent = 'Ejecutando…'; }
    else {
      const titulo = { completada: '✅ Misión completada', incompleta: '⚠️ Misión incompleta',
        error: '⛔ Misión detenida por error', rechazado: '⛔ Código rechazado' }[sim.resultado];
      banner.className = 'banner ' + sim.resultado;
      banner.textContent = `${titulo}. ${sim.mensaje}`;
    }
    pintarGutter(sim && !sim.resultado ? (sim.instrucciones[sim.indice - 1] || {}).linea : (sim && sim.resultado === 'completada' ? sim.linea : null));
  }

  /* ---------- Ejecución ---------- */
  function detener() { if (timer) { clearTimeout(timer); timer = null; } btnEjecutar.textContent = '▶ Ejecutar'; }

  function prepararSimulacion() {
    if (sim && !sim.resultado) return true; // hay una a medias
    lineaError = null;
    sim = Sim.crearSimulacion(codigoParaSimular());
    if (sim.resultado === 'rechazado') { lineaError = sim.linea; render(); return false; }
    if (sim.instrucciones.length === 0) {
      sim.resultado = 'incompleta';
      sim.mensaje = 'Misión incompleta: el programa está vacío.';
      render(); return false;
    }
    return true;
  }

  function avanzar() {
    const antes = sim.estado.posicion.join(',');
    Sim.paso(sim);
    if (sim.resultado === 'error') {
      lineaError = sim.linea;
      robotEl.classList.remove('choque'); void robotEl.offsetWidth; robotEl.classList.add('choque');
    }
    render();
    return antes;
  }

  function tick() {
    avanzar();
    if (sim.resultado) { detener(); return; }
    timer = setTimeout(tick, 1100 - Number($('#velocidad').value) * 100);
  }

  btnEjecutar.addEventListener('click', () => {
    if (timer) { detener(); return; } // pausa
    if (sim && sim.resultado) { sim = null; lineaError = null; render(); }
    if (!prepararSimulacion()) return;
    btnEjecutar.textContent = '⏸ Pausar';
    tick();
  });

  btnPaso.addEventListener('click', () => {
    if (timer) detener();
    if (sim && sim.resultado) { sim = null; lineaError = null; render(); }
    if (!prepararSimulacion()) return;
    avanzar();
  });

  function reiniciar() { detener(); sim = null; lineaError = null; render(); }
  $('#btnReiniciar').addEventListener('click', reiniciar);
  $('#btnLimpiar').addEventListener('click', () => { editor.value = ''; reiniciar(); editor.focus(); });

  /* Bloques: añaden una línea al final del código */
  document.querySelectorAll('.bloque').forEach((b) => b.addEventListener('click', () => {
    const v = editor.value;
    editor.value = (v === '' || v.endsWith('\n') ? v : v + '\n') + b.dataset.code + '\n';
    editor.scrollTop = editor.scrollHeight;
    detener(); sim = null; lineaError = null; render();
  }));

  /* ---------- Casos de prueba ---------- */
  const sel = $('#selCaso');
  Sim.CASOS.forEach((c) => { const o = document.createElement('option'); o.value = c.id; o.textContent = c.titulo; sel.appendChild(o); });
  const caso = () => Sim.CASOS.find((c) => c.id === sel.value);
  function mostrarEsperado() { $('#esperado').textContent = 'Resultado esperado: ' + caso().esperado; }
  sel.addEventListener('change', mostrarEsperado);
  mostrarEsperado();

  $('#btnCargar').addEventListener('click', () => {
    editor.value = modo === 'python'
      ? ['from spike import PrimeHub, MotorPair', 'from spike.control import wait_for_seconds', '', 'hub = PrimeHub()', "motor_pair = MotorPair('A', 'B')", '', '# Caso de prueba: ' + caso().titulo, ...caso().codigo].join('\n')
      : caso().codigo.join('\n');
    reiniciar();
    editor.scrollTop = 0;
  });

  const TITULOS = { completada: 'Misión completada', incompleta: 'Misión incompleta', error: 'Misión detenida por error', rechazado: 'Código rechazado' };
  $('#btnTodos').addEventListener('click', () => {
    const cuerpo = $('#tablaPruebas');
    cuerpo.innerHTML = '';
    Sim.CASOS.forEach((c) => {
      const s = Sim.ejecutar(c.codigo.join('\n'));
      const ok = Sim.cumple(s, c.chequeo);
      const e = s.estado;
      const tr = document.createElement('tr');
      const celda = (txtc, pre) => { const td = document.createElement('td'); if (pre) { const p = document.createElement('pre'); p.textContent = txtc; td.appendChild(p); } else td.textContent = txtc; return td; };
      const th = document.createElement('th'); th.scope = 'row'; th.textContent = c.titulo; tr.appendChild(th);
      tr.appendChild(celda(c.codigo.map((l, i) => `${i + 1}: ${l}`).join('\n'), true));
      tr.appendChild(celda(c.esperado));
      tr.appendChild(celda(`${TITULOS[s.resultado]}. ${s.mensaje} Posición (${e.posicion[0]}, ${e.posicion[1]}), energía ${e.energia}, módulo ${e.modulo}.`));
      const r = celda(ok ? '✔ Sí' : '✘ No'); r.className = ok ? 'si' : 'no'; tr.appendChild(r);
      cuerpo.appendChild(tr);
    });
    $('#tablaCaja').hidden = false;
    $('#tablaCaja').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  /* Programas de ejemplo iniciales */
  const CODIGO_INSTRUCCIONES = Sim.CASOS[0].codigo.join('\n');
  const CODIGO_PYTHON = `from hub import port
import runloop, motor, motor_pair, color_sensor, force_sensor, distance_sensor, color

GIRO_90 = 180  # grados de rueda para girar 90° sobre el sitio
VEL = 300


async def girar(sentido):
    # sentido = 1 derecha, -1 izquierda
    await motor_pair.move_for_degrees(motor_pair.PAIR_1, GIRO_90, 100 * sentido, velocity=VEL)


async def avanzar_hasta_contacto():
    motor_pair.move(motor_pair.PAIR_1, 0, velocity=VEL)
    while not force_sensor.pressed(port.E):
        await runloop.sleep_ms(10)
    motor_pair.stop(motor_pair.PAIR_1)


async def avanzar_hasta_color(objetivo):
    motor_pair.move(motor_pair.PAIR_1, 0, velocity=VEL)
    while color_sensor.color(port.D) != objetivo:
        await runloop.sleep_ms(10)
    motor_pair.stop(motor_pair.PAIR_1)


async def main():
    motor_pair.pair(motor_pair.PAIR_1, port.A, port.B)

    # 1. Recoger la sección del cuerpo (sensor de fuerza)
    await avanzar_hasta_contacto()
    await motor.run_for_degrees(port.C, 90, 500)

    # 2. Avanzar hasta detectar el obstáculo (sensor ultrasónico)
    motor_pair.move(motor_pair.PAIR_1, 0, velocity=VEL)
    while True:
        d = distance_sensor.distance(port.F)
        if d != -1 and d < 120:
            break
        await runloop.sleep_ms(10)
    motor_pair.stop(motor_pair.PAIR_1)

    # 3. Esquivar el obstáculo por arriba
    await girar(-1)
    await motor_pair.move_for_degrees(motor_pair.PAIR_1, 330, 0, velocity=VEL)
    await girar(1)
    await motor_pair.move_for_degrees(motor_pair.PAIR_1, 860, 0, velocity=VEL)
    await girar(1)
    await motor_pair.move_for_degrees(motor_pair.PAIR_1, 330, 0, velocity=VEL)
    await girar(-1)

    # 4. Buscar la plataforma azul (sensor de color) y montar el cuerpo
    await avanzar_hasta_color(color.BLUE)
    await motor_pair.move_for_degrees(motor_pair.PAIR_1, 300, 0, velocity=VEL)
    await motor.run_for_degrees(port.C, -90, 500)
    print("Cuerpo montado")

    # 5. Ir por la ojiva
    await girar(-1)
    await avanzar_hasta_contacto()
    await motor.run_for_degrees(port.C, 90, 500)

    # 6. Volver a la plataforma y montar la ojiva
    await girar(1)
    await girar(1)
    await avanzar_hasta_color(color.BLUE)
    await motor_pair.move_for_degrees(motor_pair.PAIR_1, 160, 0, velocity=VEL)
    await motor.run_for_degrees(port.C, -90, 500)


runloop.run(main())`;
  editor.value = CODIGO_INSTRUCCIONES;
  render();
})();
