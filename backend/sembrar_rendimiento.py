"""
PR-01: carga 200 sesiones ficticias en la cuenta de prueba indicada.

Uso (desde la carpeta backend, con el entorno virtual activo y DATABASE_URL definida):
    python sembrar_rendimiento.py CORREO            # crea los datos
    python sembrar_rendimiento.py CORREO --archivar # los archiva (no hay borrado físico)

Reparto: "Prueba PR-01 01" con 30 sesiones (para el borrador de 30 sesiones)
y 17 pacientes más con 10 sesiones cada uno = 200 sesiones.
Todo el contenido es ficticio. No lo ejecutes sobre una cuenta con datos reales.
"""
import os
import sys
import uuid
from datetime import date, datetime, time, timedelta

import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from django.conf import settings  # noqa: E402
from django.db import transaction  # noqa: E402
from django.utils import timezone  # noqa: E402

from clinica.models import Cita, Paciente, RegistroSesion  # noqa: E402
from cuentas.models import Usuaria  # noqa: E402

PREFIJO = "Prueba PR-01"
SESIONES_PRIMER_PACIENTE = 30
PACIENTES_RESTANTES = 17
SESIONES_RESTANTES = 10
OBJETIVOS = "Mantiene la atención en la tarea durante el tiempo indicado y sigue la secuencia de pasos con apoyo verbal mínimo."
OBSERVACIONES = (
    "Sesión ficticia de prueba. Se trabaja coordinación fina con materiales de distinta textura; "
    "el paciente completa la actividad propuesta y requiere pausas breves. Sin incidentes."
)
RETRO = "Se sugiere repetir en casa la actividad de clasificación de objetos durante diez minutos al día."


def confirmar(correo):
    bd = settings.DATABASES["default"]
    destino = bd.get("HOST") or bd.get("NAME")
    print(f"Base de datos destino: {destino}")
    print(f"Cuenta: {correo}")
    return input('Escribe SI para continuar: ').strip() == "SI"


def archivar(usuaria):
    with transaction.atomic():
        pacientes = Paciente.objects.filter(propietaria=usuaria, nombre__startswith=PREFIJO)
        ahora = timezone.now()
        n_reg = RegistroSesion.objects.filter(cita__paciente__in=pacientes).update(
            archivado=True, modificado_en=ahora
        )
        n_pac = pacientes.update(archivado=True, modificado_en=ahora)
    print(f"Archivados: {n_pac} pacientes y {n_reg} registros.")


def sembrar(usuaria):
    if Paciente.objects.filter(propietaria=usuaria, nombre__startswith=PREFIJO).exists():
        sys.exit("Ya existen datos de PR-01 en esa cuenta. Archívalos con --archivar si quieres repetir.")
    ahora = timezone.now()
    pacientes, citas, registros = [], [], []
    plan = [(1, SESIONES_PRIMER_PACIENTE)] + [
        (k, SESIONES_RESTANTES) for k in range(2, 2 + PACIENTES_RESTANTES)
    ]
    for k, n in plan:
        paciente = Paciente(
            id=uuid.uuid4(), propietaria=usuaria, nombre=f"{PREFIJO} {k:02d}",
            fecha_nacimiento=date(2016, 3, 1) + timedelta(days=k),
            antecedentes="Dato ficticio de prueba.", motivo_consulta="Dato ficticio de prueba.",
            archivado=False, creado_en=ahora, modificado_en=ahora,
        )
        pacientes.append(paciente)
        inicio = date(2026, 1, 5) + timedelta(days=k)
        for j in range(n):
            dia = inicio + timedelta(days=7 * j)
            fecha_hora = timezone.make_aware(datetime.combine(dia, time(10, 0)))
            cita = Cita(
                id=uuid.uuid4(), paciente=paciente, fecha_hora=fecha_hora, estado="confirmada",
                creado_en=ahora, modificado_en=ahora,
            )
            citas.append(cita)
            registros.append(RegistroSesion(
                id=uuid.uuid4(), cita=cita, observaciones=f"{OBSERVACIONES} (sesión {j + 1})",
                objetivos_cumplidos=OBJETIVOS, retroalimentacion_familia=RETRO,
                archivado=False, creado_en=ahora, modificado_en=ahora,
            ))
    with transaction.atomic():
        Paciente.objects.bulk_create(pacientes)
        Cita.objects.bulk_create(citas)
        RegistroSesion.objects.bulk_create(registros)
    print(f"Creados: {len(pacientes)} pacientes, {len(citas)} citas, {len(registros)} sesiones.")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    correo = sys.argv[1]
    try:
        usuaria = Usuaria.objects.get(email=correo)
    except Usuaria.DoesNotExist:
        sys.exit("No existe esa cuenta.")
    if not confirmar(correo):
        sys.exit("Cancelado.")
    if "--archivar" in sys.argv:
        archivar(usuaria)
    else:
        sembrar(usuaria)
