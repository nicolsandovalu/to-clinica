/** Piezas de maquetación compartidas por las pantallas. */
import React, { createContext, useContext } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icono } from '../ui/componentes';
import { ESCALA_FUENTE_MAXIMA, colores, espaciado, tipografia } from '../ui/tema';

/** `true` dentro de la navegación principal, cuyo encabezado ya respeta la barra de estado. */
export const ContextoDentroDePrincipal = createContext(false);

export function Pantalla({ children, testID }: { children: React.ReactNode; testID?: string }) {
  const dentro = useContext(ContextoDentroDePrincipal);
  // SafeAreaView recorta el scroll bajo la barra de estado: el contenido nunca se superpone con ella.
  return (
    <SafeAreaView style={estilos.fondo} edges={dentro ? [] : ['top', 'left', 'right']}>
      <KeyboardAvoidingView style={estilos.fondo} behavior="padding">
        <ScrollView
          style={estilos.fondo}
          contentContainerStyle={estilos.contenido}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          testID={testID}
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Titulo({ children }: { children: string }) {
  return (
    <Text style={estilos.titulo} accessibilityRole="header" maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}>
      {children}
    </Text>
  );
}

export function Subtitulo({ children }: { children: string }) {
  return (
    <Text
      style={estilos.subtitulo}
      accessibilityRole="header"
      maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}
    >
      {children}
    </Text>
  );
}

export function Parrafo({ children }: { children: React.ReactNode }) {
  return (
    <Text style={estilos.parrafo} maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}>
      {children}
    </Text>
  );
}

/** Mensaje de error anunciado por el lector de pantalla; ícono + texto. */
export function MensajeError({ mensaje }: { mensaje: string | null }) {
  if (mensaje === null) return null;
  return (
    <View style={estilos.error} accessible accessibilityRole="alert" accessibilityLiveRegion="assertive">
      <Icono nombre="warning-outline" color={colores.error} tamano={18} />
      <Text style={[estilos.textoError, estilos.flexible]} maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}>
        {mensaje}
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: colores.fondo },
  contenido: {
    flexGrow: 1,
    padding: espaciado.l,
    paddingBottom: espaciado.xxl,
    gap: espaciado.l,
  },
  titulo: { ...tipografia.titulo, color: colores.texto },
  subtitulo: { ...tipografia.subtitulo, color: colores.texto },
  parrafo: { ...tipografia.cuerpo, color: colores.texto },
  error: {
    flexDirection: 'row',
    gap: espaciado.s,
    padding: espaciado.m,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colores.error,
    backgroundColor: colores.errorFondo,
  },
  textoError: { ...tipografia.cuerpo, color: colores.error },
  flexible: { flex: 1 },
});
