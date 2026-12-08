/** E2 — Agenda: citas del día, estado editable en 1 toque, registro de sesión y confirmación por WhatsApp. */
import React, { useEffect, useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { IRepositorioClinico } from '../data/repositorio';
import { ESTADOS_CITA, EstadoCita } from '../data/tipos';
import { CitaConPaciente, listarCitasDelDia } from '../modules/pacientes-agenda/servicio';
import {
  construirEnlaceConfirmacionWhatsApp,
  formatearFechaHoraCita,
} from '../modules/pacientes-agenda/whatsapp';
import {
  BotonPrimario,
  BotonSecundario,
  Avatar,
  CHIPS_ESTADO_CITA,
  ChipEstado,
  Icono,
  Tarjeta,
} from '../ui/componentes';
import {
  AREA_TACTIL_MINIMA,
  ESCALA_FUENTE_MAXIMA,
  colores,
  espaciado,
  fuentes,
  radios,
  tipografia,
} from '../ui/tema';
import { MensajeError, Pantalla, Parrafo, Titulo } from './base';

export const TEXTO_SESION_REGISTRADA = 'Sesión registrada';
const CHIP_SESION_REGISTRADA = { variante: 'exito', icono: 'document-text-outline', texto: TEXTO_SESION_REGISTRADA } as const;
export const TEXTO_SIN_TELEFONO = 'Agregar teléfono del apoderado';
export const MENSAJE_ERROR_AGENDA = 'No se pudo actualizar la agenda. Inténtalo de nuevo.';

export interface PropsAgenda {
  readonly repositorio: IRepositorioClinico;
  /** Navega a E4 (Registro de sesión) para la cita indicada. */
  readonly alRegistrarSesion: (citaId: string) => void;
  /** Día a mostrar; por defecto hoy. */
  readonly dia?: Date;
  /** Lleva a la lista de pacientes, desde donde se agendan las citas. */
  readonly alIrAPacientes?: () => void;
  /** Abre la ficha en edición (para agregar el teléfono del apoderado). */
  readonly alEditarPaciente?: (pacienteId: string) => void;
}

/** Fecha larga en español, por ejemplo «lunes 23 de noviembre». */
export function formatearDia(dia: Date): string {
  const texto = dia.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function horaLocal(fechaHora: string): string {
  return formatearFechaHoraCita(fechaHora).split(' a las ')[1] ?? '';
}

/** Insignia con el estado actual; al tocarla abre una hoja inferior para elegir el nuevo estado. */
function InsigniaEstado({
  citaId,
  actual,
  alCambiar,
  nombrePaciente,
}: {
  citaId: string;
  actual: EstadoCita;
  alCambiar: (estado: EstadoCita) => void;
  nombrePaciente: string;
}) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setAbierta(true)}
        accessibilityRole="button"
        accessibilityLabel={`Estado: ${CHIPS_ESTADO_CITA[actual].texto}, cita de ${nombrePaciente}`}
        accessibilityHint="Toca para cambiar el estado"
        testID={`badge-estado-${citaId}`}
        hitSlop={6}
        style={estilos.insignia}
      >
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <ChipEstado {...CHIPS_ESTADO_CITA[actual]} />
        </View>
        <Icono nombre="chevron-down" color={colores.textoSecundario} tamano={16} />
      </Pressable>
      <Modal visible={abierta} transparent animationType="slide" onRequestClose={() => setAbierta(false)}>
        <Pressable
          style={estilos.telon}
          onPress={() => setAbierta(false)}
          accessibilityLabel="Cerrar sin cambiar el estado"
          accessibilityRole="button"
        >
          <Pressable style={estilos.hoja} onPress={() => undefined} accessible={false}>
            <Text style={estilos.tituloHoja} accessibilityRole="header" maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}>
              Estado de la cita de {nombrePaciente}
            </Text>
            {ESTADOS_CITA.map((estado) => {
              const seleccionado = estado === actual;
              return (
                <Pressable
                  key={estado}
                  onPress={() => {
                    setAbierta(false);
                    if (!seleccionado) alCambiar(estado);
                  }}
                  accessibilityRole="radio"
                  accessibilityLabel={`${CHIPS_ESTADO_CITA[estado].texto}, cita de ${nombrePaciente}`}
                  accessibilityState={{ selected: seleccionado }}
                  testID={`estado-${estado}`}
                  style={[estilos.opcionEstado, seleccionado && estilos.opcionEstadoActiva]}
                >
                  <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                    <ChipEstado {...CHIPS_ESTADO_CITA[estado]} />
                  </View>
                  {seleccionado ? <Icono nombre="checkmark" color={colores.primario} tamano={20} /> : null}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

export function Agenda({ repositorio, alRegistrarSesion, dia, alIrAPacientes, alEditarPaciente }: PropsAgenda) {
  const [citas, setCitas] = useState<CitaConPaciente[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [recarga, setRecarga] = useState(0);
  const [verCanceladas, setVerCanceladas] = useState(false);

  useEffect(() => {
    let activo = true;
    listarCitasDelDia(repositorio, dia)
      .then((lista) => {
        if (!activo) return;
        setCitas(lista);
        setError(null);
      })
      .catch(() => {
        if (activo) setError(MENSAJE_ERROR_AGENDA);
      });
    return () => {
      activo = false;
    };
  }, [repositorio, dia, recarga]);

  const cambiarEstado = async (citaId: string, estado: EstadoCita) => {
    try {
      await repositorio.actualizarCita(citaId, { estado });
      setRecarga((n) => n + 1);
    } catch {
      setError(MENSAJE_ERROR_AGENDA);
    }
  };

  const solicitarConfirmacion = async (item: CitaConPaciente) => {
    const enlace = construirEnlaceConfirmacionWhatsApp(
      item.apoderado?.telefono,
      item.paciente.nombre,
      item.cita.fecha_hora,
    );
    if (enlace === null) return;
    try {
      await Linking.openURL(enlace);
    } catch {
      setError('No se pudo abrir WhatsApp en este teléfono.');
    }
  };

  // Las canceladas se pliegan: no deben llenar la agenda del día.
  const activas = citas.filter((c) => c.cita.estado !== 'cancelada');
  const canceladas = citas.filter((c) => c.cita.estado === 'cancelada');
  const visibles = verCanceladas ? citas : activas;

  return (
    <Pantalla testID="pantalla-agenda">
      <Titulo>Agenda de hoy</Titulo>
      <Text style={estilos.fecha} maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA} testID="fecha-agenda">
        {formatearDia(dia ?? new Date())}
        {activas.length > 0 ? ` (${activas.length === 1 ? '1 cita' : `${activas.length} citas`})` : ''}
      </Text>
      <MensajeError mensaje={error} />
      {activas.length === 0 ? (
        <>
          <Parrafo>No hay citas para hoy.</Parrafo>
          <Parrafo>Para agendar una, abre un paciente y pulsa «Agendar cita».</Parrafo>
          {alIrAPacientes !== undefined ? (
            <BotonSecundario titulo="Ir a pacientes" onPress={alIrAPacientes} testID="agenda-ir-pacientes" />
          ) : null}
        </>
      ) : null}
      {visibles.map((item) => {
        const tieneTelefono = construirEnlaceConfirmacionWhatsApp(
          item.apoderado?.telefono,
          item.paciente.nombre,
          item.cita.fecha_hora,
        ) !== null;
        return (
          <Tarjeta key={item.cita.id} testID={`cita-${item.cita.id}`}>
            <View style={estilos.encabezadoCita}>
              <Text style={estilos.hora} maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}>
                {horaLocal(item.cita.fecha_hora)}
              </Text>
              <InsigniaEstado
                citaId={item.cita.id}
                actual={item.cita.estado}
                nombrePaciente={item.paciente.nombre}
                alCambiar={(estado) => void cambiarEstado(item.cita.id, estado)}
              />
            </View>
            <View style={estilos.filaPaciente}>
              <Avatar nombre={item.paciente.nombre} />
              <Text style={[estilos.nombre, estilos.flexible]} maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}>
                {item.paciente.nombre}
              </Text>
            </View>
            {item.sesionRegistrada ? (
              <View style={estilos.filaSesion} testID={`sesion-registrada-${item.cita.id}`}>
                <ChipEstado {...CHIP_SESION_REGISTRADA} />
              </View>
            ) : null}
            <BotonPrimario
              titulo="Registrar sesión"
              icono="mic-outline"
              accessibilityLabel={`Registrar sesión de ${item.paciente.nombre}`}
              onPress={() => alRegistrarSesion(item.cita.id)}
              testID={`registrar-${item.cita.id}`}
            />
            {tieneTelefono ? (
              <BotonSecundario
                titulo="Confirmar por WhatsApp"
                icono="logo-whatsapp"
                accessibilityLabel={`Solicitar confirmación a ${item.paciente.nombre} por WhatsApp`}
                onPress={() => void solicitarConfirmacion(item)}
                testID={`confirmar-${item.cita.id}`}
              />
            ) : (
              <>
                <BotonSecundario
                  titulo="Confirmar por WhatsApp"
                  icono="logo-whatsapp"
                  accessibilityHint={TEXTO_SIN_TELEFONO}
                  deshabilitado
                  onPress={() => undefined}
                  testID={`confirmar-${item.cita.id}`}
                />
                <Text style={estilos.aviso} maxFontSizeMultiplier={ESCALA_FUENTE_MAXIMA}>
                  {TEXTO_SIN_TELEFONO}
                </Text>
                {alEditarPaciente !== undefined ? (
                  <BotonSecundario
                    titulo="Agregar teléfono"
                    accessibilityLabel={`Agregar teléfono del apoderado de ${item.paciente.nombre}`}
                    onPress={() => alEditarPaciente(item.paciente.id)}
                    testID={`agregar-telefono-${item.cita.id}`}
                  />
                ) : null}
              </>
            )}
          </Tarjeta>
        );
      })}
      {canceladas.length > 0 ? (
        <BotonSecundario
          titulo={verCanceladas ? 'Ocultar canceladas' : `Ver canceladas (${canceladas.length})`}
          onPress={() => setVerCanceladas((v) => !v)}
          testID="agenda-alternar-canceladas"
        />
      ) : null}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  aviso: { ...tipografia.auxiliar, color: colores.textoSecundario },
  fecha: { ...tipografia.cuerpo, color: colores.textoSecundario },
  hora: { fontFamily: fuentes.negrita, fontSize: 28, lineHeight: 36, color: colores.primario },
  nombre: { ...tipografia.cuerpoDestacado, color: colores.texto },
  encabezadoCita: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaciado.m },
  filaSesion: { flexDirection: 'row' },
  filaPaciente: { flexDirection: 'row', alignItems: 'center', gap: espaciado.m },
  flexible: { flex: 1 },
  insignia: {
    minHeight: AREA_TACTIL_MINIMA,
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: espaciado.xs,
  },
  telon: { flex: 1, justifyContent: 'flex-end', backgroundColor: colores.telon },
  hoja: {
    gap: espaciado.s,
    padding: espaciado.l,
    paddingBottom: espaciado.xxl,
    borderTopLeftRadius: radios.l,
    borderTopRightRadius: radios.l,
    backgroundColor: colores.superficie,
  },
  tituloHoja: { ...tipografia.cuerpoDestacado, color: colores.texto, marginBottom: espaciado.xs },
  opcionEstado: {
    minHeight: AREA_TACTIL_MINIMA,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: espaciado.m,
    borderRadius: radios.m,
    borderWidth: 1,
    borderColor: colores.bordeSuave,
  },
  opcionEstadoActiva: { borderColor: colores.primario, backgroundColor: colores.fondo },
});
