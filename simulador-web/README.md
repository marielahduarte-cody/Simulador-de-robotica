# Simulador de transporte espacial

## Uso
1. Extrae el ZIP.
2. Abre `index.html` en un navegador moderno.
3. En **1. Programa**, elige entre **Instrucciones** y **Python LEGO SPIKE Prime**.

## Modos de programación
- **Instrucciones:** permite escribir `mover("norte")`, `mover("sur")`, `mover("este")`, `mover("oeste")`, `recoger()` y `entregar()`.
- **Python LEGO SPIKE Prime:** carga el ejemplo de Python proporcionado, con importaciones de `hub`, `runloop`, `motor`, `motor_pair`, sensores y `color`.

El modo Python conserva el código en el editor. Para el ejemplo incluido, el tablero 2D interpreta los hitos de contacto y detección del color azul como una ruta didáctica equivalente de recogida y entrega. **No ejecuta las API de SPIKE Prime ni controla un hub o robot físico.** Para ejecutar el programa en el robot, debe cargarse en el entorno compatible de LEGO SPIKE.

Los paneles de estación, estado, energía, registro y casos de prueba permanecen incluidos.
