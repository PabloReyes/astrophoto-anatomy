export const steps = [
  { id: 'captura', label: 'Captura', question: '¿Qué ve <br>la cámara?', description: 'Una exposición al cielo se llama <em>light</em>. Cada píxel guarda una cantidad de luz. Compara una toma de 30 segundos con la fotografía publicada de Orión.', next: 'Calibrar la toma' },
  { id: 'calibracion', label: 'Calibración', question: '¿Qué añade <br>el instrumento?', description: 'Tapa el telescopio sin cambiar los 30 segundos. ¿Qué queda en la imagen? Prueba también con luz uniforme y con una lectura casi instantánea.', next: 'Apilar las tomas' },
  { id: 'apilado', label: 'Apilado', question: '¿Qué cambia <br>al sumar tiempo?', description: 'En cada toma varían los fotones que llegan y la lectura del sensor. Al promediar exposiciones alineadas, los detalles de la nebulosa se repiten y el grano disminuye.', next: 'Descubrir el color' },
  { id: 'color', label: 'Color', question: '¿De dónde <br>sale el color?', description: 'El hidrógeno de Orión emite parte de su luz en rojo. Cada filtro del sensor mide una banda de longitudes de onda. Aísla una banda y vuelve a reunir las tres.', next: 'Revelar la imagen' },
  { id: 'revelado', label: 'Revelado', question: '¿Qué escondía <br>la oscuridad?', description: 'Muchos píxeles contienen una señal débil. Estira su brillo en pantalla y observa cómo aparecen los filamentos de gas. La carga medida por la cámara sigue siendo la misma.', next: 'Volver a la captura' },
] as const

export const frames = {
  light: { name: 'Light', action: 'Abrir la tapa', note: 'La tapa está abierta. Esta toma contiene la nebulosa, el fondo del cielo y las huellas del instrumento.', effect: 'La calibración completa resta el dark, divide por el flat y descuenta el fondo conocido del cielo.' },
  dark: { name: 'Dark', action: 'Tapar el tubo', note: 'Con la tapa puesta, algunos píxeles siguen brillando. La temperatura del sensor, la ganancia y los 30 s de exposición coinciden con el light.', effect: 'Resta el dark maestro al light. Desaparece buena parte de la señal térmica repetible de los píxeles calientes. Quedan fluctuaciones aleatorias.' },
  flat: { name: 'Flat', action: 'Luz uniforme', note: 'Una luz uniforme deja ver las esquinas oscuras y la sombra de una mota. El enfoque, la cámara y el tren óptico conservan su posición.', effect: 'Divide el light corregido de dark por la respuesta del flat normalizado. Se recupera el brillo relativo de los bordes y de la zona bajo la mota.' },
  bias: { name: 'Bias', action: 'Lectura mínima', note: 'Con la tapa puesta y la exposición mínima aparece un nivel electrónico de partida. Varias lecturas permiten estimar su patrón.', effect: 'Aquí el bias maestro se resta del flat corto antes de normalizarlo. El dark de 30 s ya incluye su propio bias.' },
} as const
