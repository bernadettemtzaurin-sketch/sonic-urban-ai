// Guías de instalación por tipo de servicio de Compu Digital.
// Cada paso: t = título, how = qué hacer, checks = lista que el técnico confirma,
// fields = datos que captura, ai = qué debe aparecer en la foto (descripciones en inglés para OWL-ViT),
// epp = revisar casco y chaleco del técnico con el modelo de seguridad.

const SEGURIDAD = {
  t: 'Seguridad antes de empezar', epp: true,
  how: 'Foto del técnico o la cuadrilla en el sitio, con su equipo puesto. La app revisa casco y chaleco.',
  checks: ['Área de trabajo delimitada (conos o cinta)', 'Escalera o andamio revisado', 'Arnés y línea de vida si se trabaja a más de 1.8 m', 'Permiso de trabajo de la planta firmado'],
  fields: []
};
const LIMPIEZA = {
  t: 'Orden, limpieza y entrega',
  how: 'Foto general del área terminada. Se retiran residuos, retazos de cable y material sobrante.',
  checks: ['Sin residuos ni retazos de cable', 'Plafones y tapas en su lugar', 'Se explicó al cliente cómo usar el equipo'],
  fields: [{ k: 'obs', label: 'Observaciones para el cliente', type: 'textarea' }]
};

export const SERVICIOS = {
  cctv: { name: 'Videovigilancia (CCTV)', icon: '◉', steps: [
    SEGURIDAD,
    { t: 'Punto de instalación', how: 'Foto del lugar donde irá la cámara, antes de instalar.', checks: ['Altura y ángulo acordados con el cliente', 'Sin obstáculos en el campo de visión'], fields: [{ k: 'ubic', label: 'Ubicación (ej. Andén 2, poste norte)' }] },
    { t: 'Cableado y canalización', how: 'Foto del recorrido del cable: canaleta, tubería o charola.', tip: 'Ningún cable suelto: todo dentro de canaleta, sujeto cada 50 cm y con etiqueta en ambos extremos.', ai: { what: 'cableado', prompts: ['network cables', 'a cable conduit', 'a bundle of cables'] },
      checks: ['Cable UTP Cat 6 o coaxial según proyecto', 'Cable dentro de canaleta o tubería', 'Etiquetado en ambos extremos'], fields: [{ k: 'metros', label: 'Metros de cable', type: 'number' }] },
    { t: 'Montaje de la cámara', how: 'Foto de la cámara ya fija en su base.', tip: 'En exterior deja un bucle de goteo en el cable y sella la caja de conexiones.', ai: { what: 'cámara de seguridad', prompts: ['a security camera', 'a CCTV camera', 'a dome camera', 'a bullet camera'] },
      checks: ['Base firme, sin juego', 'Conexiones selladas contra agua (exterior)'], fields: [{ k: 'serie', label: 'Número de serie de la cámara' }] },
    { t: 'Conexión al grabador', how: 'Foto del NVR / DVR con la cámara conectada.', ai: { what: 'grabador NVR / DVR', prompts: ['a network video recorder', 'a DVR box'] },
      checks: ['Puerto y canal anotados', 'Grabador conectado a no-break'], fields: [{ k: 'ip', label: 'IP o canal de la cámara' }] },
    { t: 'Prueba de imagen', how: 'Foto del monitor mostrando la imagen de la cámara.', ai: { what: 'monitor con imagen', prompts: ['a computer monitor', 'a screen showing a camera image'] },
      checks: ['Imagen enfocada', 'Visión nocturna probada', 'Grabación activa y fecha/hora correctas'] },
    LIMPIEZA] },
  red: { name: 'Red y cableado estructurado', icon: '⌗', steps: [
    SEGURIDAD,
    { t: 'Rack o gabinete', how: 'Foto del rack instalado y anclado.', ai: { what: 'rack o gabinete', prompts: ['a server rack', 'a network cabinet'] }, checks: ['Anclado a muro o piso', 'Tierra física conectada'] },
    { t: 'Switch y patch panel', how: 'Foto frontal del switch y el patch panel.', ai: { what: 'switch / patch panel', prompts: ['a network switch', 'an ethernet switch', 'a patch panel'] },
      checks: ['Patch cords del largo correcto', 'Organizadores horizontales instalados'], fields: [{ k: 'puertos', label: 'Puertos usados', type: 'number' }] },
    { t: 'Peinado y etiquetado', how: 'Foto del cableado dentro del rack.', tip: 'Peina por grupos hacia el organizador lateral, amarra con velcro (no cinchos) y etiqueta cada puerto igual que su salida.', ai: { what: 'cableado ordenado', prompts: ['network cables', 'ethernet cables', 'a bundle of cables'] },
      checks: ['Cables peinados y amarrados con velcro', 'Cada nodo etiquetado igual en rack y en la salida'] },
    { t: 'Certificación de nodos', how: 'Foto de la pantalla del certificador o del reporte.', checks: ['Todos los nodos pasan la prueba'], fields: [{ k: 'nodos', label: 'Nodos certificados', type: 'number' }, { k: 'fallas', label: 'Nodos con falla', type: 'number' }] },
    { t: 'Energía y respaldo', how: 'Foto del no-break y la regleta del rack.', ai: { what: 'no-break / UPS', prompts: ['a UPS battery backup', 'an uninterruptible power supply', 'a power strip'] }, checks: ['Equipo activo conectado a no-break'] },
    LIMPIEZA] },
  fibra: { name: 'Fibra óptica', icon: '≈', steps: [
    SEGURIDAD,
    { t: 'Ruta y canalización', how: 'Foto del tendido de la fibra (charola, ducto o poste).', checks: ['Radio de curvatura respetado', 'Holgura (reserva) dejada en cada extremo'], fields: [{ k: 'metros', label: 'Metros de fibra', type: 'number' }] },
    { t: 'Fusión o empalme', how: 'Foto de la empalmadora mostrando la pérdida estimada.', checks: ['Protector termocontráctil en cada fusión'], fields: [{ k: 'perdida', label: 'Pérdida por empalme (dB)', type: 'number' }] },
    { t: 'Distribuidor (ODF) o caja', how: 'Foto del distribuidor con las fibras conectadas.', ai: { what: 'distribuidor de fibra', prompts: ['a fiber optic patch panel', 'a patch panel', 'fiber optic cables'] }, checks: ['Bandeja cerrada', 'Hilos identificados'] },
    { t: 'Medición', how: 'Foto del medidor de potencia u OTDR.', checks: ['Medición dentro de lo esperado'], fields: [{ k: 'dbm', label: 'Potencia recibida (dBm)', type: 'number' }] },
    LIMPIEZA] },
  acceso: { name: 'Control de acceso', icon: '⌂', steps: [
    SEGURIDAD,
    { t: 'Lector', how: 'Foto del lector instalado junto a la puerta.', ai: { what: 'lector', prompts: ['a fingerprint reader', 'a card reader', 'an access control keypad'] }, checks: ['Altura cómoda (1.2–1.4 m)', 'Cableado oculto'] },
    { t: 'Cerradura o electroimán', how: 'Foto de la cerradura en la puerta.', ai: { what: 'cerradura', prompts: ['a magnetic door lock', 'an electric door lock', 'a door'] }, checks: ['Alineada, cierra sin forzar', 'Botón de salida instalado'] },
    { t: 'Fuente y respaldo', how: 'Foto de la fuente / batería del control.', checks: ['Batería de respaldo conectada'] },
    { t: 'Prueba de apertura', how: 'Foto o video corto de la puerta abriendo con el lector.', checks: ['Abre con usuario autorizado', 'No abre con usuario no registrado'], fields: [{ k: 'usuarios', label: 'Usuarios dados de alta', type: 'number' }] },
    LIMPIEZA] },
  gps: { name: 'GPS vehicular', icon: '➤', steps: [
    { t: 'Unidad recibida', how: 'Foto del vehículo con placas visibles.', checks: ['Revisión de golpes o fallas previas con el chofer'], fields: [{ k: 'placas', label: 'Placas' }, { k: 'km', label: 'Kilometraje', type: 'number' }] },
    { t: 'Instalación del equipo', how: 'Foto del equipo GPS en su lugar (oculto).', checks: ['Equipo oculto y fijo', 'Antena con vista al cielo'], fields: [{ k: 'imei', label: 'IMEI del equipo' }] },
    { t: 'Conexión eléctrica', how: 'Foto de las conexiones a corriente e ignición.', checks: ['Conexiones soldadas y aisladas', 'Fusible en línea'] },
    { t: 'Prueba en plataforma', how: 'Foto de la plataforma mostrando la unidad reportando.', checks: ['Ubicación correcta', 'Encendido / apagado de motor reportado'] },
    LIMPIEZA] }
};
