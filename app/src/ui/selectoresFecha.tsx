/**
 * Selectores nativos de fecha y hora (`@react-native-community/datetimepicker`).
 * Valores de entrada y salida: fecha `AAAA-MM-DD` y hora `HH:MM`; lo que ve la usuaria es
 * `DD-MM-AAAA` y `HH:MM`. Android abre el diálogo del sistema; iOS muestra una hoja inferior.
 */
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import React, { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { BotonPrimario, BotonSecundario, Icono, type NombreIcono } from './componentes';
import {
  AREA_TACTIL_MINIMA,
  ESCALA_FUENTE_MAXIMA,
  colores,
  espaciado,
  radios,
  tipografia,
} from './tema';

const dos = (n: number) => String(n).padStart(2, '0');

/** `AAAA-MM-DD` (hora local) de un `Date`. */
export function aIsoFecha(d: Date): string {
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/** `HH:MM` de un `Date`. */
export function aHoraTexto(d: Date): string {
  return `${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

/** `Date` local a mediodía para `AAAA-MM-DD`; `null` si no es una fecha real. */
export function desdeIsoFecha(valor: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor.trim());
  if (m === null) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return aIsoFecha(d) === valor.trim() ? d : null;
}

function desdeHoraTexto(valor: string): Date {
  const m = /^(\d{2}):(\d{2})$/.exec(valor.trim());
  const d = new Date();
  d.setHours(m === null ? 9 : Number(m[1]), m === null ? 0 : Number(m[2]), 0, 0);
  return d;
}

/** `DD-MM-AAAA` para mostrar. */
export function mostrarFecha(iso: string): string {
  const d = desdeIsoFecha(iso);
  return d === null ? '' : `${dos(d.getDate())}-${dos(d.getMonth() + 1)}-${d.getFullYear()}`;
}

interface PropsSelector {
  readonly etiqueta: string;
  /** Valor actual (`AAAA-MM-DD` o `HH:MM`); vacío si no hay. */
  readonly valor: string;
  readonly alCambiar: (nuevo: string) => void;
  readonly error?: string | null;
  readonly ayuda?: string;
  readonly testID?: string;
}

interface PropsBase extends PropsSelector {
  readonly modo: 'date' | 'time';
  readonly icono: NombreIcono;
  readonly textoVacio: string;
  readonly mostrar: (valor: string) => string;
  readonly aValor: (d: Date) => string;
  readonly aDate: (valor: string) => Date;
  readonly maximo?: Date;
  readonly minimo?: Date;
  /** Si es `true`, aparece «Quitar» cuando hay un valor. */
  readonly opcional?: boolean;
}

function SelectorNativo(p: PropsBase) {
  const [abierto, setAbierto] = useState(false);
  const [provisorio, setProvisorio] = useState<Date>(() => p.aDate(p.valor));
  const hayError = typeof p.error === 'string' && p.error.length > 0;
  const texto = p.valor.length > 0 ? p.mostrar(p.valor) : '';

  const abrir = () => {
    const actual = p.aDate(p.valor);
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: actual,
        mode: p.modo,
        is24Hour: true,
        maximumDate: p.maximo,
        minimumDate: p.minimo,
        onValueChange: (_evento, fecha) => p.alCambiar(p.aValor(fecha)),
      });
      return;
    }
    setProvisorio(actual);
    setAbierto(true);
  };

  return (
    <View style={estilos.campo}>
      <Text style={estilos.etiqueta} maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}>
        {p.etiqueta}
      </Text>
      <Pressable
        onPress={abrir}
        accessibilityRole="button"
        accessibilityLabel={`${p.etiqueta}: ${texto.length > 0 ? texto : 'sin seleccionar'}`}
        accessibilityHint="Abre el selector"
        testID={p.testID}
        style={[estilos.entrada, hayError && estilos.entradaConError]}
      >
        <Icono nombre={p.icono} color={colores.primario} tamano={20} />
        <Text
          style={[estilos.textoEntrada, texto.length === 0 && estilos.textoVacio]}
          maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}
        >
          {texto.length > 0 ? texto : p.textoVacio}
        </Text>
      </Pressable>
      {p.opcional === true && p.valor.length > 0 ? (
        <Pressable
          onPress={() => p.alCambiar('')}
          accessibilityRole="button"
          accessibilityLabel={`Quitar ${p.etiqueta}`}
          style={estilos.quitar}
        >
          <Text style={estilos.textoQuitar} maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}>
            Quitar
          </Text>
        </Pressable>
      ) : null}
      {hayError ? (
        <View style={estilos.filaError} accessible accessibilityRole="alert" accessibilityLiveRegion="polite">
          <Icono nombre="warning-outline" color={colores.error} />
          <Text style={estilos.textoError} maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}>
            {p.error}
          </Text>
        </View>
      ) : p.ayuda !== undefined ? (
        <Text style={estilos.textoAyuda} maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}>
          {p.ayuda}
        </Text>
      ) : null}

      {Platform.OS === 'ios' ? (
        <Modal visible={abierto} transparent animationType="slide" onRequestClose={() => setAbierto(false)}>
          <View style={estilos.telon}>
            <View style={estilos.hoja}>
              <DateTimePicker
                value={provisorio}
                mode={p.modo}
                display="spinner"
                is24Hour
                locale="es-CL"
                maximumDate={p.maximo}
                minimumDate={p.minimo}
                onValueChange={(_evento, fecha) => setProvisorio(fecha)}
                testID="selector-nativo"
              />
              <BotonPrimario
                titulo="Listo"
                onPress={() => {
                  p.alCambiar(p.aValor(provisorio));
                  setAbierto(false);
                }}
                testID="selector-listo"
              />
              <BotonSecundario titulo="Cancelar" onPress={() => setAbierto(false)} />
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

export function CampoFecha(
  p: PropsSelector & { readonly opcional?: boolean; readonly maximo?: Date; readonly minimo?: Date },
) {
  return (
    <SelectorNativo
      {...p}
      modo="date"
      icono="calendar-outline"
      textoVacio="Seleccionar fecha"
      mostrar={mostrarFecha}
      aValor={aIsoFecha}
      aDate={(v) => desdeIsoFecha(v) ?? new Date()}
    />
  );
}

export function CampoHora(p: PropsSelector) {
  return (
    <SelectorNativo
      {...p}
      modo="time"
      icono="time-outline"
      textoVacio="Seleccionar hora"
      mostrar={(v) => v}
      aValor={aHoraTexto}
      aDate={desdeHoraTexto}
    />
  );
}

const estilos = StyleSheet.create({
  campo: { gap: espaciado.xs },
  etiqueta: { ...tipografia.etiqueta, color: colores.texto },
  entrada: {
    minHeight: AREA_TACTIL_MINIMA,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.s,
    paddingHorizontal: espaciado.m,
    paddingVertical: espaciado.m,
    borderWidth: 1,
    borderColor: colores.borde,
    borderRadius: radios.s,
    backgroundColor: colores.superficie,
  },
  entradaConError: { borderColor: colores.error, borderWidth: 2 },
  textoEntrada: { ...tipografia.cuerpo, color: colores.texto, flexShrink: 1 },
  textoVacio: { color: colores.textoSecundario },
  quitar: { alignSelf: 'flex-start', minHeight: AREA_TACTIL_MINIMA, justifyContent: 'center' },
  textoQuitar: { ...tipografia.etiqueta, color: colores.primario },
  filaError: { flexDirection: 'row', alignItems: 'flex-start', gap: espaciado.xs },
  textoError: { ...tipografia.auxiliar, color: colores.error, flex: 1 },
  textoAyuda: { ...tipografia.auxiliar, color: colores.textoSecundario },
  telon: { flex: 1, justifyContent: 'flex-end', backgroundColor: colores.telon },
  hoja: {
    gap: espaciado.m,
    padding: espaciado.l,
    borderTopLeftRadius: radios.l,
    borderTopRightRadius: radios.l,
    backgroundColor: colores.superficie,
  },
});
