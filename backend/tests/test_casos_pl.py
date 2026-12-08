"""Casos del plan PL en el servidor: PL-02 (nombre), PL-06 (contraseña) y PL-09 (5.000 caracteres)."""
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError

from .test_seguridad import BaseSeguridad, T0, url


class PL06ContrasenaTests(BaseSeguridad):
    def test_siete_caracteres_se_rechaza_y_ocho_se_acepta(self):
        with self.assertRaises(ValidationError):
            validate_password("Ab#1xyz")  # 7 caracteres con las 4 clases
        validate_password("Ab#1xyzw")  # 8 caracteres con las 4 clases


class PL02NombreTests(BaseSeguridad):
    def _crear_paciente(self, nombre):
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.token_a.key}")
        return self.client.post(
            url("pacientes"),
            {"nombre": nombre, "creado_en": T0, "modificado_en": T0},
            format="json",
        )

    def test_nombre_vacio_se_rechaza(self):
        self.assertEqual(self._crear_paciente("").status_code, 400)

    def test_limite_de_200_caracteres(self):
        self.assertEqual(self._crear_paciente("a" * 120).status_code, 201)
        self.assertEqual(self._crear_paciente("a" * 200).status_code, 201)
        self.assertEqual(self._crear_paciente("a" * 201).status_code, 400)


class PL09TextoLargoTests(BaseSeguridad):
    def test_5000_caracteres_por_categoria_se_aceptan_y_5001_no(self):
        from clinica.models import Cita, Paciente

        paciente = Paciente.objects.create(propietaria=self.a, nombre="P", creado_en=T0, modificado_en=T0)
        cita = Cita.objects.create(paciente=paciente, fecha_hora=T0, creado_en=T0, modificado_en=T0)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.token_a.key}")
        cuerpo = {
            "cita": str(cita.pk),
            "observaciones": "a" * 5000,
            "objetivos_cumplidos": "b" * 5000,
            "retroalimentacion_familia": "c" * 5000,
            "creado_en": T0,
            "modificado_en": T0,
        }
        ok = self.client.post(url("registros"), cuerpo, format="json")
        self.assertEqual(ok.status_code, 201, ok.content)
        self.assertEqual(len(ok.json()["observaciones"]), 5000)
        cita2 = Cita.objects.create(paciente=paciente, fecha_hora="2026-03-03T12:00:00Z", creado_en=T0, modificado_en=T0)
        cuerpo.update({"cita": str(cita2.pk), "observaciones": "a" * 5001})
        self.assertEqual(self.client.post(url("registros"), cuerpo, format="json").status_code, 400)
