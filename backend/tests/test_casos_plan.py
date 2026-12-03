"""Casos del plan EV2 sin prueba explícita: PS-01 (resto), PS-02, PS-04 (HTTPS) y PS-07."""
import logging
from unittest.mock import patch

from django.test import override_settings

from .test_seguridad import BaseSeguridad, T0, url


class PS01ApoderadoAjenoTests(BaseSeguridad):
    def test_paciente_propio_no_se_vincula_a_apoderado_ajeno(self):
        from clinica.models import Paciente

        propio = Paciente.objects.create(
            propietaria=self.a, nombre="Paciente A", creado_en=T0, modificado_en=T0
        )
        self.como(self.token_a)
        respuesta = self.client.patch(
            url("pacientes", propio.pk), {"apoderado": str(self.apoderado_b.pk)}, format="json"
        )
        self.assertEqual(respuesta.status_code, 400)
        propio.refresh_from_db()
        self.assertIsNone(propio.apoderado_id)


class _Captura(logging.Handler):
    def __init__(self):
        super().__init__(level=logging.DEBUG)
        self.lineas = []

    def emit(self, record):
        self.lineas.append(self.format(record))


@override_settings(DEBUG=False, ALLOWED_HOSTS=["testserver"])
class PS07ErrorInternoTests(BaseSeguridad):
    def test_error_500_no_expone_detalles_ni_texto_clinico(self):
        secreto = "TEXTO-CLINICO-FICTICIO-PS07"
        captura = _Captura()
        raiz = logging.getLogger()
        loggers = [raiz, logging.getLogger("django.request"), logging.getLogger("clinica")]
        for registrador in loggers:
            registrador.addHandler(captura)
        try:
            self.como(self.token_a)
            self.client.raise_request_exception = False
            with patch("clinica.sync._aplicar", side_effect=RuntimeError("fallo-interno-PS07")):
                respuesta = self.client.post(
                    "/api/clinica/sincronizar/",
                    {"operaciones": [{
                        "op_id": "7f1c2b9e-1111-4a2b-9c3d-000000000007",
                        "entidad": "registro_sesion",
                        "datos": {"observaciones": secreto},
                    }]},
                    format="json",
                )
        finally:
            for registrador in loggers:
                registrador.removeHandler(captura)
        self.assertEqual(respuesta.status_code, 500)
        cuerpo = respuesta.content.decode()
        for prohibido in (secreto, "fallo-interno-PS07", "Traceback"):
            self.assertNotIn(prohibido, cuerpo)
        self.assertNotIn(secreto, "\n".join(captura.lineas))


class PS02InyeccionSqlTests(BaseSeguridad):
    def test_nombre_con_sql_se_guarda_como_texto_literal(self):
        from clinica.models import Paciente

        ataque = "'; DROP TABLE clinica_paciente; --"
        self.como(self.token_a)
        respuesta = self.client.post(url("pacientes"), {"nombre": ataque}, format="json")
        self.assertEqual(respuesta.status_code, 201)
        self.assertEqual(Paciente.objects.get(pk=respuesta.json()["id"]).nombre, ataque)
        # La tabla sigue intacta, incluido el dato que ya existía.
        self.assertTrue(Paciente.objects.filter(pk=self.paciente_b.pk).exists())


@override_settings(SECURE_SSL_REDIRECT=True)
class PS04HttpsTests(BaseSeguridad):
    def test_http_redirige_a_https(self):
        respuesta = self.client.get(url("pacientes"))
        self.assertEqual(respuesta.status_code, 301)
        self.assertTrue(respuesta["Location"].startswith("https://"))

    def test_https_no_redirige_y_exige_token(self):
        self.assertEqual(self.client.get(url("pacientes"), secure=True).status_code, 401)
