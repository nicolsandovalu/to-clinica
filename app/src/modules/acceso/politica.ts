/**
 * Política de Privacidad mostrada en C1. Al cambiar el texto se debe subir
 * `VERSION_POLITICA`: la app volverá a exigir la aceptación (AUT-08).
 *
 * Versión 1.1 (02-12-2026): declara los proveedores de infraestructura (Render y Neon)
 * y la transferencia internacional de datos. No contó con revisión legal externa: la
 * responsable de su contenido es la profesional tratante que usa la app.
 */
export const VERSION_POLITICA = '1.1';

export interface SeccionPolitica {
  readonly titulo: string;
  readonly parrafos: readonly string[];
}

export const SECCIONES_POLITICA: readonly SeccionPolitica[] = [
  {
    titulo: '1. Qué es esta aplicación',
    parrafos: [
      'TO Clínica es una herramienta de uso profesional y personal para registrar la agenda y las sesiones de terapia ocupacional. Solo tú, como profesional tratante, tienes una cuenta.',
    ],
  },
  {
    titulo: '2. Qué datos se guardan',
    parrafos: [
      'Datos de identificación de pacientes y apoderados (nombre, fecha de nacimiento, teléfono) y datos sensibles de salud (antecedentes, motivo de consulta y registros de sesión), según las leyes chilenas N.º 19.628 y N.º 20.584.',
      'El dictado por voz se transcribe en el propio teléfono. La aplicación no guarda ni envía archivos de audio.',
    ],
  },
  {
    titulo: '3. Dónde se guardan y cómo se protegen',
    parrafos: [
      'Los datos se guardan cifrados en este teléfono. Como respaldo, se envían mediante conexión cifrada (HTTPS) a un servidor del proyecto alojado en Render, que guarda la información en una base de datos PostgreSQL de Neon ubicada en São Paulo (Brasil). Solo tu cuenta puede ver tus datos.',
      'Por eso tus datos se almacenan fuera de Chile. Render y Neon son proveedores de infraestructura: guardan la información cifrada, pero no la usan para otros fines.',
      'La aplicación se bloquea con la huella, el rostro o el PIN del teléfono al abrirla, tras 5 minutos sin uso o tras 60 segundos en segundo plano.',
    ],
  },
  {
    titulo: '4. Conservación',
    parrafos: [
      'Las fichas clínicas no se eliminan: solo pueden archivarse, para cumplir el plazo mínimo de conservación de 15 años que exige la Ley N.º 20.584.',
    ],
  },
  {
    titulo: '5. Con quién se comparten',
    parrafos: [
      'No se venden ni se ceden datos a terceros, y no se usan servicios de inteligencia artificial en la nube. Solo participan Render y Neon, como proveedores de almacenamiento y respaldo (sección 3). Los mensajes a apoderados se abren en WhatsApp sin incluir información clínica y eres tú quien decide enviarlos.',
    ],
  },
  {
    titulo: '6. Tu responsabilidad',
    parrafos: [
      'Como profesional eres responsable de contar con el consentimiento de pacientes o apoderados para registrar sus datos, informarles que el respaldo se guarda en servidores fuera de Chile, mantener el bloqueo de pantalla del teléfono activado y no compartir tu contraseña.',
    ],
  },
];
