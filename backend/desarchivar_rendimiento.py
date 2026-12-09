"""
PR-01: reactiva (desarchiva) los pacientes y sesiones ficticios "Prueba PR-01 NN" de una cuenta.
Copia este archivo a la carpeta backend y ejecútalo igual que sembrar_rendimiento.py:
    python desarchivar_rendimiento.py CORREO
Necesita DJANGO_SECRET_KEY y DATABASE_URL definidas en la ventana de PowerShell.
"""
import os
import sys

import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from django.conf import settings  # noqa: E402
from django.db import transaction  # noqa: E402
from django.utils import timezone  # noqa: E402

from clinica.models import Paciente, RegistroSesion  # noqa: E402
from cuentas.models import Usuaria  # noqa: E402

PREFIJO = "Prueba PR-01"

if len(sys.argv) < 2:
    sys.exit(__doc__)
correo = sys.argv[1]
try:
    usuaria = Usuaria.objects.get(email=correo)
except Usuaria.DoesNotExist:
    sys.exit("No existe esa cuenta.")
bd = settings.DATABASES["default"]
print(f"Base de datos destino: {bd.get('HOST') or bd.get('NAME')}")
print(f"Cuenta: {correo}")
if input("Escribe SI para continuar: ").strip() != "SI":
    sys.exit("Cancelado.")
with transaction.atomic():
    pacientes = Paciente.objects.filter(propietaria=usuaria, nombre__startswith=PREFIJO)
    ahora = timezone.now()
    n_reg = RegistroSesion.objects.filter(cita__paciente__in=pacientes).update(
        archivado=False, modificado_en=ahora
    )
    n_pac = pacientes.update(archivado=False, modificado_en=ahora)
print(f"Reactivados: {n_pac} pacientes y {n_reg} registros.")
