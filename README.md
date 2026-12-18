# Pool 8 · Bola Loca

Juego web de billar 8 bolas, dibujado desde arriba con Canvas. Esta versión reúne control manual del taco, punto de impacto, físicas de choque, guía predictiva, efectos y sonido local.

## Cómo ejecutarlo

1. Descarga el ZIP de la rama principal o clona el repositorio.
2. Abre `index.html` en Chrome, Edge o Firefox.
3. No necesita npm, servidor local ni paquetes de terceros. Los sonidos se sintetizan con Web Audio; no se descargan archivos de audio.

## Controles

- **Apuntar:** mueve el cursor sobre la mesa.
- **Cargar fuerza:** agarra el taco y arrástralo hacia atrás. Cuanto más lo retraigas, más potencia acumula. Suelta para golpear.
- **Punto de impacto:** arrastra el punto sobre el selector de la blanca. Arriba/abajo controla follow/draw y los lados aplican efecto lateral.
- **Tiro alternativo:** el botón TIRAR o la barra espaciadora ejecutan un golpe de potencia media.
- **Sonido:** botón de nota musical en la esquina superior derecha. Los navegadores habilitan el audio tras la primera interacción.
- **Reiniciar:** botón REINICIAR o tecla R.
- **Bola en mano:** después de una falta por embocar la blanca, pulsa un espacio libre para colocarla.

## Mejoras de esta fase

- Guía de tiro hasta el primer contacto.
- Marcador fantasma de la posición ideal de la blanca al tocar una bola objetivo.
- Predicción independiente de la trayectoria de la bola objetivo y su primer rebote en banda u obstáculo.
- Trayectoria tangencial prevista de la blanca en golpes de corte.
- Efectos breves de contacto en bolas y bandas.
- Sonidos sintetizados para golpe del taco, colisiones, rebotes y embocadas, con control de silencio.
- Integración de curvatura lateral calculada usando la velocidad previa para evitar una deriva numérica sesgada.
- Se conservan las físicas de impulso, restitución, fricción tangencial, efecto y animación de caída de las troneras.

## Archivos

- `index.html`: estructura, marcador, leyenda y controles.
- `styles.css`: diseño adaptable, selector de efecto y panel de potencia.
- `game.js`: Canvas, renderizado, motor de física, predicción, sonido y controles.

## Alcance y precisión

La simulación es 2D vista desde arriba. La predicción es geométrica y muestra el primer contacto y hasta un rebote; no es un solucionador completo de trayectorias de varias bolas. Los sonidos son tonos sintéticos. El giro, el follow/draw, la fricción y las colisiones son aproximaciones jugables, no una simulación tridimensional certificada. Todavía no hay rival con IA ni multijugador online.
