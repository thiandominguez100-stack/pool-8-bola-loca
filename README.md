# Pool 8 · Bola Loca

Juego web de billar de ocho bolas. Esta rama incorpora la segunda iteración jugable, centrada en el golpe manual, el efecto de la bola blanca y una simulación de choques más consistente.

## Cómo ejecutarlo

1. Descarga el ZIP de esta rama o clona el repositorio.
2. Abre `index.html` en Chrome, Edge o Firefox.
3. No requiere npm, servidor local ni paquetes externos. Las fuentes tipográficas se cargan desde Google Fonts; el juego funciona con fuentes de sistema si no hay conexión.

## Controles

- **Apuntar:** mueve el cursor sobre la mesa.
- **Cargar fuerza:** agarra el taco y arrástralo hacia atrás. La distancia recorrida limita la potencia. Suelta el botón del ratón para ejecutar el golpe.
- **Punto de impacto:** arrastra el punto en el selector de la bola blanca. Arriba/abajo aplica efecto de avance/retroceso; izquierda/derecha aplica efecto lateral.
- **Tiro alternativo:** el botón TIRAR o la barra espaciadora ejecutan un golpe de potencia media.
- **Reiniciar:** botón REINICIAR o tecla R.
- **Bola en mano:** después de una falta por blanca embocada, pulsa un lugar libre de la mesa para colocarla.

## Mejoras de esta fase

- Colisiones de bolas con impulso normal y restitución, fricción tangencial y transferencia de giro.
- Resolución en subpasos y corrección de solapamientos para estabilizar las agrupaciones.
- Rebotes en bandas con restitución, pérdida de energía y respuesta al efecto lateral.
- Selector visual de punto de impacto y ajuste de fuerza mediante arrastre físico del taco.
- Taco que se retrae de manera visible durante la carga.
- Predicción básica del primer contacto y de la trayectoria inicial de la bola objetivo.
- Animación de cada bola al hundirse en una tronera, con profundidad, reducción de escala y desaparición gradual.
- Diseño adaptable a pantallas pequeñas y soporte de puntero táctil.

## Archivos

- `index.html`: estructura y controles.
- `styles.css`: interfaz adaptable.
- `game.js`: renderizado Canvas, controles, simulación y reglas.

## Alcance y precisión

La simulación es 2D vista desde arriba. Usa un modelo simplificado de bolas rígidas con impulso y fricción; los efectos son aproximaciones jugables, no una simulación tridimensional certificada de una mesa real. El multijugador en red y el rival con IA todavía no están incluidos.
