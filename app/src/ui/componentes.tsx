/**
 * Componentes base accesibles (WCAG 2.2 AA):
 * - área táctil mínima de 48x48 en todo elemento interactivo;
 * - `accessibilityRole` y `accessibilityLabel` explícitos;
 * - los estados se comunican con ícono + texto, nunca solo con color.
 * Los íconos (Ionicons) son decorativos y están ocultos al lector de pantalla: el texto lleva el significado.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';

import type { EstadoCita } from '../data/tipos';
import {
  AREA_TACTIL_MINIMA,
  ESCALA_FUENTE_MAXIMA,
  VarianteSemantica,
  colores,
  coloresSemanticos,
  espaciado,
  fuentes,
  radios,
  sombraTarjeta,
  tipografia,
} from './tema';

export type NombreIcono = React.ComponentProps<typeof Ionicons>['name'];

/** Ícono vectorial decorativo: oculto al lector de pantalla, el texto lleva el significado. */
export function Icono({ nombre, color, tamano = 16 }: { nombre: NombreIcono; color: string; tamano?: number }) {
  return (
    <Ionicons
      name={nombre}
      size={tamano}
      color={color}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}

// ---------- Avatar con iniciales ----------

/** Iniciales (máx. 2) de un nombre completo; «?» si no hay letras. */
export function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter((p) => p.length > 0);
  if (partes.length === 0) return '?';
  const primera = partes[0]?.charAt(0) ?? '';
  const ultima = partes.length > 1 ? (partes[partes.length - 1]?.charAt(0) ?? '') : '';
  return `${primera}${ultima}`.toUpperCase();
}

export function Avatar({ nombre, tamano = 40 }: { nombre: string; tamano?: number }) {
  return (
    <View
      style={[estilos.avatar, { width: tamano, height: tamano, borderRadius: tamano / 2 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={[estilos.textoAvatar, { fontSize: tamano * 0.38 }]} maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}>
        {iniciales(nombre)}
      </Text>
    </View>
  );
}

// ---------- Botones ----------

interface PropsBoton {
  readonly titulo: string;
  readonly onPress: () => void;
  /** Por defecto se usa `titulo`. */
  readonly accessibilityLabel?: string;
  readonly accessibilityHint?: string;
  readonly deshabilitado?: boolean;
  /** Muestra un indicador de progreso y bloquea el botón. */
  readonly cargando?: boolean;
  /** Para pestañas de navegación: indica a los lectores de pantalla cuál está activa. */
  readonly seleccionado?: boolean;
  /** Ícono vectorial a la izquierda del título. */
  readonly icono?: NombreIcono;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

function Boton({ variante, ...props }: PropsBoton & { variante: 'primario' | 'secundario' }) {
  const inactivo = props.deshabilitado === true || props.cargando === true;
  const esPrimario = variante === 'primario';
  const colorTexto = inactivo
    ? colores.deshabilitadoTexto
    : esPrimario
      ? colores.sobrePrimario
      : colores.primario;
  return (
    <Pressable
      onPress={props.onPress}
      disabled={inactivo}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel ?? props.titulo}
      accessibilityHint={props.accessibilityHint}
      accessibilityState={{
        disabled: inactivo,
        busy: props.cargando === true,
        ...(props.seleccionado === undefined ? {} : { selected: props.seleccionado }),
      }}
      testID={props.testID}
      style={({ pressed }) => [
        estilos.boton,
        esPrimario ? estilos.botonPrimario : estilos.botonSecundario,
        pressed && (esPrimario ? estilos.botonPrimarioPresionado : estilos.botonSecundarioPresionado),
        inactivo && estilos.botonInactivo,
        props.style,
      ]}
    >
      {props.cargando === true ? <ActivityIndicator color={colorTexto} /> : null}
      {props.icono !== undefined ? <Icono nombre={props.icono} color={colorTexto} tamano={18} /> : null}
      <Text
        style={[estilos.textoBoton, { color: colorTexto }]}
        maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}
      >
        {props.titulo}
      </Text>
    </Pressable>
  );
}

export function BotonPrimario(props: PropsBoton) {
  return <Boton {...props} variante="primario" />;
}

export function BotonSecundario(props: PropsBoton) {
  return <Boton {...props} variante="secundario" />;
}

// ---------- Campo de texto ----------

interface PropsCampoTexto extends Omit<TextInputProps, 'style' | 'accessibilityLabel'> {
  /** Etiqueta visible; también es el nombre accesible del campo. */
  readonly etiqueta: string;
  readonly error?: string | null;
  readonly ayuda?: string;
}

export function CampoTexto({ etiqueta, error, ayuda, ...resto }: PropsCampoTexto) {
  const [enfocado, setEnfocado] = useState(false);
  const hayError = typeof error === 'string' && error.length > 0;
  return (
    <View style={estilos.campo}>
      <Text style={estilos.etiqueta} maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}>
        {etiqueta}
      </Text>
      <TextInput
        {...resto}
        accessibilityLabel={hayError ? `${etiqueta}. Error: ${error}` : etiqueta}
        accessibilityHint={ayuda}
        placeholderTextColor={colores.textoSecundario}
        maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}
        onFocus={(evento) => {
          setEnfocado(true);
          resto.onFocus?.(evento);
        }}
        onBlur={(evento) => {
          setEnfocado(false);
          resto.onBlur?.(evento);
        }}
        style={[
          estilos.entrada,
          resto.multiline === true && estilos.entradaMultilinea,
          enfocado && estilos.entradaEnfocada,
          hayError && estilos.entradaConError,
        ]}
      />
      {hayError ? (
        <View style={estilos.filaMensaje} accessible accessibilityRole="alert" accessibilityLiveRegion="polite">
          <Icono nombre="warning-outline" color={colores.error} />
          <Text style={estilos.textoError} maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}>
            {error}
          </Text>
        </View>
      ) : ayuda !== undefined ? (
        <Text style={estilos.textoAyuda} maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}>
          {ayuda}
        </Text>
      ) : null}
    </View>
  );
}

// ---------- Tarjeta ----------

interface PropsTarjeta {
  readonly children: React.ReactNode;
  /** Si se indica, la tarjeta completa es un botón y `accessibilityLabel` es obligatorio. */
  readonly onPress?: () => void;
  readonly accessibilityLabel?: string;
  readonly accessibilityHint?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

export function Tarjeta(props: PropsTarjeta) {
  if (props.onPress === undefined) {
    return (
      <View style={[estilos.tarjeta, props.style]} testID={props.testID}>
        {props.children}
      </View>
    );
  }
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      accessibilityHint={props.accessibilityHint}
      testID={props.testID}
      style={({ pressed }) => [estilos.tarjeta, pressed && estilos.tarjetaPresionada, props.style]}
    >
      {props.children}
    </Pressable>
  );
}

// ---------- Chip de estado ----------

interface PropsChipEstado {
  readonly variante: VarianteSemantica;
  /** Ícono que acompaña siempre al texto. */
  readonly icono: NombreIcono;
  readonly texto: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function ChipEstado({ variante, icono, texto, style }: PropsChipEstado) {
  const { texto: color, fondo } = coloresSemanticos[variante];
  return (
    <View
      style={[estilos.chip, { backgroundColor: fondo, borderColor: color }, style]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={`Estado: ${texto}`}
    >
      <Icono nombre={icono} color={color} tamano={14} />
      <Text
        style={[estilos.textoChip, { color }]}
        numberOfLines={1}
        maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}
      >
        {texto}
      </Text>
    </View>
  );
}

export const CHIPS_ESTADO_CITA: Record<EstadoCita, PropsChipEstado> = {
  pendiente: { variante: 'advertencia', icono: 'time-outline', texto: 'Pendiente' },
  confirmada: { variante: 'exito', icono: 'checkmark-circle-outline', texto: 'Confirmada' },
  cancelada: { variante: 'error', icono: 'close-circle-outline', texto: 'Cancelada' },
  sin_respuesta: { variante: 'neutro', icono: 'help-circle-outline', texto: 'Sin respuesta' },
};

export function ChipEstadoCita({ estado }: { estado: EstadoCita }) {
  return <ChipEstado {...CHIPS_ESTADO_CITA[estado]} />;
}

// ---------- Banner de conexión ----------

interface PropsBannerConexion {
  readonly conectado: boolean;
  /** Cambios guardados localmente que aún no llegan al servidor. */
  readonly pendientes: number;
  /** `false` si hay pendientes pero en este momento no se está enviando nada (D-11). Por defecto se asume que sí. */
  readonly sincronizando?: boolean;
  /** `true` si el último intento de envío falló y la app esperará para reintentar (D-11). */
  readonly hayError?: boolean;
}

export function mensajeBannerConexion({ conectado, pendientes, sincronizando, hayError }: PropsBannerConexion): string {
  const cambios = pendientes === 1 ? '1 cambio' : `${pendientes} cambios`;
  if (!conectado) {
    return pendientes > 0
      ? `Sin conexión. ${cambios} guardados en este teléfono; se enviarán al reconectar.`
      : 'Sin conexión. Puedes seguir trabajando; todo se guarda en este teléfono.';
  }
  if (pendientes === 0) return 'Todo sincronizado.';
  if (hayError === true) return `${cambios} sin enviar al servidor; la app reintentará sola.`;
  if (sincronizando === false) return `${cambios} por enviar al servidor.`;
  return `Sincronizando ${cambios}…`;
}

/** Tiempo que se muestra «Sincronizado» antes de ocultarse solo. */
export const TIEMPO_AVISO_SINCRONIZADO_MS = 2000;

/** Aviso que desaparece solo; se vuelve a montar cada vez que todo queda al día. */
function AvisoAlDia({ children }: { children: React.ReactNode }) {
  const [oculto, setOculto] = useState(false);
  useEffect(() => {
    const temporizador = setTimeout(() => setOculto(true), TIEMPO_AVISO_SINCRONIZADO_MS);
    return () => clearTimeout(temporizador);
  }, []);
  return oculto ? null : <>{children}</>;
}

/**
 * Indicador compacto tipo píldora para el encabezado (no empuja el contenido):
 * «Sincronizado» se oculta solo a los 2 s; «Sin conexión» y «Sincronizando» permanecen.
 */
export function IndicadorSincronizacion(props: PropsBannerConexion) {
  const aviso = <PildoraSync {...props} />;
  return props.conectado && props.pendientes === 0 ? <AvisoAlDia>{aviso}</AvisoAlDia> : aviso;
}

function PildoraSync(props: PropsBannerConexion) {
  const conError = props.conectado && props.pendientes > 0 && props.hayError === true;
  const enEspera = props.conectado && props.pendientes > 0 && !conError && props.sincronizando === false;
  const variante: VarianteSemantica = !props.conectado || conError
    ? 'advertencia'
    : props.pendientes > 0
      ? 'info'
      : 'exito';
  const texto = !props.conectado
    ? 'Sin conexión'
    : conError
      ? 'Reintentando'
      : enEspera
        ? 'Por sincronizar'
        : props.pendientes > 0
          ? 'Sincronizando'
          : 'Sincronizado';
  const { texto: color, fondo } = coloresSemanticos[variante];
  return (
    <View
      style={[estilos.pildora, { backgroundColor: fondo }]}
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      accessibilityLabel={mensajeBannerConexion(props)}
      testID="indicador-sync"
    >
      <View style={[estilos.punto, { backgroundColor: color }]} />
      <Text style={[estilos.textoPildora, { color }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
        {texto}
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  boton: {
    minHeight: AREA_TACTIL_MINIMA,
    minWidth: AREA_TACTIL_MINIMA,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaciado.s,
    paddingHorizontal: espaciado.l,
    paddingVertical: espaciado.m,
    borderRadius: radios.m,
    borderWidth: 1,
  },
  botonPrimario: { backgroundColor: colores.primario, borderColor: colores.primario },
  botonPrimarioPresionado: {
    backgroundColor: colores.primarioPresionado,
    borderColor: colores.primarioPresionado,
  },
  botonSecundario: { backgroundColor: colores.superficie, borderColor: colores.primario },
  botonSecundarioPresionado: { backgroundColor: colores.infoFondo },
  botonInactivo: {
    backgroundColor: colores.deshabilitadoFondo,
    borderColor: colores.deshabilitadoFondo,
  },
  textoBoton: { ...tipografia.cuerpoDestacado, textAlign: 'center', flexShrink: 1 },
  avatar: { alignItems: 'center', justifyContent: 'center', backgroundColor: colores.avatarFondo },
  textoAvatar: { fontFamily: fuentes.negrita, color: colores.avatarTexto },
  campo: { gap: espaciado.xs },
  etiqueta: { ...tipografia.etiqueta, color: colores.texto },
  entrada: {
    ...tipografia.cuerpo,
    minHeight: AREA_TACTIL_MINIMA,
    paddingHorizontal: espaciado.m,
    paddingVertical: espaciado.m,
    borderWidth: 1,
    borderColor: colores.borde,
    borderRadius: radios.s,
    backgroundColor: colores.superficie,
    color: colores.texto,
  },
  entradaMultilinea: { minHeight: AREA_TACTIL_MINIMA * 2, textAlignVertical: 'top' },
  entradaEnfocada: { borderColor: colores.foco, borderWidth: 2 },
  entradaConError: { borderColor: colores.error, borderWidth: 2 },
  filaMensaje: { flexDirection: 'row', alignItems: 'flex-start', gap: espaciado.xs },
  textoError: { ...tipografia.auxiliar, color: colores.error, flex: 1 },
  textoAyuda: { ...tipografia.auxiliar, color: colores.textoSecundario },
  tarjeta: {
    minHeight: AREA_TACTIL_MINIMA,
    padding: espaciado.l,
    borderRadius: radios.l,
    borderWidth: 1,
    borderColor: colores.bordeSuave,
    backgroundColor: colores.superficie,
    gap: espaciado.s,
    ...sombraTarjeta,
  },
  tarjetaPresionada: { backgroundColor: colores.infoFondo },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: espaciado.xs,
    flexShrink: 0,
    paddingHorizontal: espaciado.m,
    paddingVertical: espaciado.xs,
    borderRadius: radios.completo,
    borderWidth: 1,
  },
  textoChip: { ...tipografia.etiqueta, flexShrink: 0 },
  pildora: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.s,
    paddingHorizontal: espaciado.m,
    paddingVertical: espaciado.xs,
    borderRadius: radios.completo,
  },
  punto: { width: 8, height: 8, borderRadius: 4 },
  textoPildora: { ...tipografia.etiqueta, fontSize: 12, lineHeight: 16 },
});
