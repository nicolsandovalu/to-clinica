/**
 * Navegación principal tras desbloquear: Agenda (E2), Pacientes/Ficha (E3),
 * Registro (E4), Historial, Borrador (E5) y Formularios (C2/C3).
 * El encabezado muestra una píldora compacta con el estado de sincronización (`useSincronizacion`)
 * y el botón discreto de cerrar sesión (con confirmación).
 */
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IRepositorioClinico } from '../data/repositorio';
import type { GestorAcceso, EstadoAcceso } from '../modules/acceso/gestorAcceso';
import type { MotorSync } from '../modules/sincronizacion/motorSync';
import { obtenerOCrearCitaDeHoy } from '../modules/pacientes-agenda/servicio';
import { conNotificacionDeCambios } from '../modules/sincronizacion/notificador';
import { useSincronizacion } from '../modules/sincronizacion/useSincronizacion';
import { Icono, IndicadorSincronizacion, type NombreIcono } from '../ui/componentes';
import { AREA_TACTIL_MINIMA, colores, espaciado, fuentes, radios, tipografia } from '../ui/tema';
import { Agenda } from './Agenda';
import { Borrador } from './Borrador';
import { ContextoDentroDePrincipal } from './base';
import { FormularioCita, FormularioPaciente } from './Formularios';
import { Historial } from './Historial';
import { Pacientes } from './Pacientes';
import { Registro } from './Registro';

export type Ruta =
  | { readonly pantalla: 'agenda' }
  | { readonly pantalla: 'pacientes' }
  | { readonly pantalla: 'registro'; readonly citaId: string }
  | { readonly pantalla: 'historial'; readonly pacienteId: string }
  | { readonly pantalla: 'borrador'; readonly pacienteId?: string }
  | { readonly pantalla: 'formPaciente'; readonly pacienteId?: string }
  | { readonly pantalla: 'formCita'; readonly pacienteId: string };

export interface PropsPrincipal {
  readonly repositorio: IRepositorioClinico;
  readonly motor: MotorSync;
  readonly gestor: GestorAcceso;
  readonly sesion: NonNullable<EstadoAcceso['sesion']>;
  readonly rutaInicial?: Ruta;
}

export function Principal({ repositorio, motor, gestor, sesion, rutaInicial }: PropsPrincipal) {
  const [ruta, setRuta] = useState<Ruta>(rutaInicial ?? { pantalla: 'agenda' });
  const margenes = useSafeAreaInsets();
  const sync = useSincronizacion(motor);
  const { notificarCambioLocal } = sync;
  const repo = useMemo(
    () => conNotificacionDeCambios(repositorio, notificarCambioLocal),
    [repositorio, notificarCambioLocal],
  );

  const irAgenda = () => setRuta({ pantalla: 'agenda' });
  const irPacientes = () => setRuta({ pantalla: 'pacientes' });

  let contenido: React.ReactNode;
  switch (ruta.pantalla) {
    case 'agenda':
      contenido = (
        <Agenda
          repositorio={repo}
          alRegistrarSesion={(citaId) => setRuta({ pantalla: 'registro', citaId })}
          alIrAPacientes={irPacientes}
          alEditarPaciente={(pacienteId) => setRuta({ pantalla: 'formPaciente', pacienteId })}
        />
      );
      break;
    case 'pacientes':
      contenido = (
        <Pacientes
          repositorio={repo}
          alNuevoPaciente={() => setRuta({ pantalla: 'formPaciente' })}
          alEditar={(pacienteId) => setRuta({ pantalla: 'formPaciente', pacienteId })}
          alAgendar={(pacienteId) => setRuta({ pantalla: 'formCita', pacienteId })}
          alRegistrarAhora={(pacienteId) => {
            void obtenerOCrearCitaDeHoy(repo, pacienteId).then((cita) =>
              setRuta({ pantalla: 'registro', citaId: cita.id }),
            );
          }}
          alHistorial={(pacienteId) => setRuta({ pantalla: 'historial', pacienteId })}
          alBorrador={(pacienteId) => setRuta({ pantalla: 'borrador', pacienteId })}
        />
      );
      break;
    case 'registro':
      contenido = (
        <Registro
          key={ruta.citaId}
          repositorio={repo}
          citaId={ruta.citaId}
          alVerSiguiente={irAgenda}
          alIrAlSiguiente={(citaId) => setRuta({ pantalla: 'registro', citaId })}
        />
      );
      break;
    case 'historial':
      contenido = <Historial repositorio={repo} pacienteId={ruta.pacienteId} alVolver={irPacientes} />;
      break;
    case 'borrador':
      contenido = (
        <Borrador
          repositorio={repo}
          pacienteId={ruta.pacienteId}
          profesional={sesion.email}
          alVolver={irPacientes}
        />
      );
      break;
    case 'formPaciente':
      contenido = (
        <FormularioPaciente
          repositorio={repo}
          propietariaId={sesion.usuaria_id}
          pacienteId={ruta.pacienteId}
          alTerminar={irPacientes}
          alCancelar={irPacientes}
        />
      );
      break;
    case 'formCita':
      contenido = (
        <FormularioCita
          repositorio={repo}
          pacienteId={ruta.pacienteId}
          alTerminar={irAgenda}
          alVolver={irPacientes}
        />
      );
      break;
  }
  const seccion = seccionDe(ruta);
  return pantalla(contenido);

  function confirmarSalida() {
    Alert.alert('Cerrar sesión', '¿Quieres cerrar tu sesión en este teléfono?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Cerrar sesión', style: 'destructive', onPress: () => void gestor.cerrarSesion() },
    ]);
  }

  function pantalla(cuerpo: React.ReactNode) {
    return (
      <ContextoDentroDePrincipal.Provider value>
        <View style={estilos.raiz} testID="principal">
          <View style={[estilos.encabezado, { paddingTop: margenes.top + espaciado.s }]}>
            <Text style={estilos.marca} accessibilityRole="header" maxFontSizeMultiplier={1.3}>
              TO Clínica
            </Text>
            <View style={estilos.acciones}>
              <IndicadorSincronizacion
                conectado={sync.conectado}
                pendientes={sync.pendientes}
                sincronizando={sync.sincronizando}
                hayError={sync.ultimoError !== null}
              />
              <Pressable
                onPress={confirmarSalida}
                accessibilityRole="button"
                accessibilityLabel="Cerrar sesión"
                testID="boton-salir"
                hitSlop={4}
                style={({ pressed }) => [estilos.salir, pressed && estilos.salirPresionado]}
              >
                <Icono nombre="log-out-outline" color={colores.textoSecundario} tamano={22} />
              </Pressable>
            </View>
          </View>
          {ruta.pantalla !== 'pacientes' && ruta.pantalla !== 'agenda' ? (
            (
              <Pressable
                onPress={irAgenda}
                accessibilityRole="button"
                accessibilityLabel="Volver a la agenda"
                accessibilityHint="Regresa a la agenda del día sin guardar los cambios pendientes"
                testID="volver-agenda"
                style={({ pressed }) => [estilos.volver, pressed && estilos.salirPresionado]}
              >
                <Icono nombre="arrow-back" color={colores.primario} tamano={20} />
                <Text style={estilos.textoVolver} maxFontSizeMultiplier={1.5}>
                  Volver a la agenda
                </Text>
              </Pressable>
            )
          ) : null}
          <View style={estilos.cuerpo}>{cuerpo}</View>
          <View
            style={[estilos.barra, { paddingBottom: espaciado.s + margenes.bottom }]}
            accessibilityRole="tablist"
          >
            <Pestana
              titulo="Agenda"
              icono="calendar-outline"
              iconoActivo="calendar"
              activa={seccion === 'agenda'}
              onPress={irAgenda}
              testID="nav-agenda"
            />
            <Pestana
              titulo="Pacientes"
              icono="people-outline"
              iconoActivo="people"
              activa={seccion === 'pacientes'}
              onPress={irPacientes}
              testID="nav-pacientes"
            />
            <Pestana
              titulo="Informe"
              icono="document-text-outline"
              iconoActivo="document-text"
              activa={seccion === 'informe'}
              onPress={() => setRuta({ pantalla: 'borrador' })}
              testID="nav-informe"
            />
          </View>
        </View>
      </ContextoDentroDePrincipal.Provider>
    );
  }
}

type Seccion = 'agenda' | 'pacientes' | 'informe';

/** Pestaña de la barra inferior a la que pertenece cada pantalla (la activa se resalta). */
export function seccionDe(ruta: Ruta): Seccion {
  switch (ruta.pantalla) {
    case 'agenda':
    case 'registro':
      return 'agenda';
    case 'borrador':
      return 'informe';
    default:
      return 'pacientes';
  }
}

function Pestana({
  titulo,
  icono,
  iconoActivo,
  activa,
  onPress,
  testID,
}: {
  titulo: string;
  icono: NombreIcono;
  iconoActivo: NombreIcono;
  activa: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={titulo}
      accessibilityState={{ selected: activa }}
      testID={testID}
      style={estilos.opcion}
    >
      <View style={[estilos.icono, activa && estilos.iconoActivo]}>
        <Icono
          nombre={activa ? iconoActivo : icono}
          color={activa ? colores.primario : colores.textoSecundario}
          tamano={22}
        />
      </View>
      <Text
        style={[estilos.etiquetaPestana, activa && estilos.etiquetaActiva]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
      >
        {titulo}
      </Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: colores.fondo },
  encabezado: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: espaciado.l,
    paddingBottom: espaciado.s,
    backgroundColor: colores.fondo,
  },
  marca: { ...tipografia.cuerpoDestacado, color: colores.primario },
  acciones: { flexDirection: 'row', alignItems: 'center', gap: espaciado.s },
  salir: {
    width: AREA_TACTIL_MINIMA,
    height: AREA_TACTIL_MINIMA,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radios.completo,
  },
  salirPresionado: { backgroundColor: colores.neutroFondo },
  volver: {
    minHeight: AREA_TACTIL_MINIMA,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.s,
    paddingHorizontal: espaciado.l,
    paddingVertical: espaciado.s,
  },
  textoVolver: { ...tipografia.cuerpoDestacado, color: colores.primario, flexShrink: 1 },
  cuerpo: { flex: 1 },
  barra: {
    flexDirection: 'row',
    paddingTop: espaciado.s,
    paddingHorizontal: espaciado.s,
    borderTopWidth: 1,
    borderTopColor: colores.bordeSuave,
    backgroundColor: colores.superficie,
  },
  opcion: { flex: 1, minHeight: AREA_TACTIL_MINIMA, alignItems: 'center', gap: 2 },
  icono: {
    width: 56,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radios.completo,
  },
  iconoActivo: { backgroundColor: colores.avatarFondo },
  etiquetaPestana: { fontSize: 12, lineHeight: 16, fontFamily: fuentes.medio, color: colores.textoSecundario },
  etiquetaActiva: { fontFamily: fuentes.negrita, color: colores.primario },
});
