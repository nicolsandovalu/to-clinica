"""Restricción CHECK de estado de cita y validadores de entrada."""
import uuid

from django.db import IntegrityError, transaction
from django.utils import timezone

from clinica.models import Cita

from .test_seguridad import BaseSeguridad, url


class CitaEstadoCheckTests(BaseSeguridad):
    def _paciente(self):
        return self.paciente_b

    def test_base_de_datos_rechaza_estado_invalido(self):
        paciente = self._paciente()
        ahora = timezone.now()
        with self.assertRaises(IntegrityError), transaction.atomic():
            Cita.objects.create(
                id=uuid.uuid4(), paciente=paciente, fecha_hora=ahora, estado="inventado",
                creado_en=ahora, modificado_en=ahora,
            )

    def test_base_de_datos_acepta_estado_valido(self):
        paciente = self._paciente()
        ahora = timezone.now()
        Cita.objects.create(
            id=uuid.uuid4(), paciente=paciente, fecha_hora=ahora, estado="sin_respuesta",
            creado_en=ahora, modificado_en=ahora,
        )


class ValidadoresEntradaTests(BaseSeguridad):
    def setUp(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.token_a.key}")

    def _crear(self, **extra):
        datos = {"id": str(uuid.uuid4()), "nombre": "Paciente", **extra}
        return self.client.post(url("pacientes"), datos, format="json", secure=True)

    def test_nombre_en_blanco_se_rechaza(self):
        self.assertEqual(self._crear(nombre="   ").status_code, 400)

    def test_fecha_nacimiento_futura_se_rechaza(self):
        self.assertEqual(self._crear(fecha_nacimiento="2999-01-01").status_code, 400)

    def test_antecedentes_demasiado_largos_se_rechazan(self):
        self.assertEqual(self._crear(antecedentes="x" * 5001).status_code, 400)
