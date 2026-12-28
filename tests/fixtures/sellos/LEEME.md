Sellos digitales FALSOS para pruebas, generados con openssl (no son del SAT ni sirven para timbrar).
Contraseña de todas las llaves: 12345678a. RFC de prueba del SAT: CACX7605101P8.

- csd: sello vigente (solo firma), 4 años desde su creación
- efirma: simula una e.firma (también cifra y acuerda llaves)
- otro: sello vigente de otro RFC (EKU9003173C9)
- Para probar un sello vencido se usa csd con una fecha posterior a su vencimiento.
- vencido: el mismo sello de csd (usa csd.key) pero vigente solo de 2022 a 2025: ya venció
