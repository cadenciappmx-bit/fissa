# Matriz de pruebas (bloque 10)

Un caso por cada concepto y cada regla del catálogo fiscal (edición 2026.12-v1), más los errores que más pasan. Cada caso de esta página es una prueba automática: si el catálogo o el código cambian y el resultado deja de ser el esperado, la prueba falla. Esta página se genera de las mismas tablas que usan las pruebas (`tests/casos/`), así que no puede quedar distinta.

Cada concepto se prueba de punta a punta: decisión del catálogo → cálculo de la factura → comprobante → revisión del simulador de timbrado → XML del CFDI 4.0, validado contra el esquema oficial del SAT (`cfdv40.xsd`). Se prueba con un paciente persona física y con una empresa (con retenciones).

Es una herramienta de revisión: no sustituye a un contador.

## Conceptos (39)

| Concepto | Quién factura | Caso | Resultado esperado |
| --- | --- | --- | --- |
| C002 Consulta podológica | Podólogo | Podólogo confirma que es su atención ordinaria | Se factura: clave 85121703, unidad E48, IVA 16% |
| C003 Quiropodia (uñas y callosidades) | Podólogo | Quiropodia como atención ordinaria | Se factura: clave 85121703, unidad E48, IVA 16% |
| C004 Tratamiento de uña encarnada | Podólogo | Uña encarnada como atención ordinaria | Se factura: clave 85121703, unidad E48, IVA 16% |
| C005 Curación de pie diabético | Podólogo | Curación de pie diabético como atención ordinaria | Se factura: clave 85121703, unidad E48, IVA 16% |
| C007 Medicina de patente vendida aparte (ej. antimicótico) | Podólogo | Clotrimazol en crema vendido aparte | Se factura: clave 51101805, unidad XTU, IVA 0% |
| C008 Crema hidratante o cosmética para pies | Podólogo | Crema hidratante para pies | Se factura: clave 53131614, unidad XTU, IVA 16% |
| C009 Plantillas u órtesis | Podólogo | Plantillas a la medida, por par | Se factura: clave 46182208, unidad PR, IVA 16% |
| C010 Material de curación vendido aparte (gasas, vendas) | Podólogo | Paquete de gasas vendido aparte | Se factura: clave 42311512, unidad XPK, IVA 16% |
| C011 Consulta de nutrición | Nutriólogo | Consulta de nutrición | Se factura: clave 85151600, unidad E48, IVA 16% |
| C012 Plan de alimentación o programa de control de peso | Nutriólogo | Plan de alimentación descrito como programación de la nutrición | Se factura: clave 85151601, unidad E48, IVA 16% |
| C013 Medición de composición corporal | Nutriólogo | Medición cobrada aparte, con resolución documentada por administración | Se factura: clave 85151600, unidad E48, IVA 16% |
| C014 Consulta de nutrición en línea | Nutriólogo | Consulta en línea a paciente en México | Se factura: clave 85151600, unidad E48, IVA 16% |
| C015 Suplemento alimenticio | Nutriólogo | Suplemento vitamínico: no es medicina ni alimento, va al 16% | Se factura: clave 51191905, unidad XBX, IVA 16% |
| C016 Alimentos no preparados (fruta, verdura, despensa) | Nutriólogo | Plátano por kilo: alimento sin preparar al 0% | Se factura: clave 50307025, unidad KGM, IVA 0% |
| C017 Consulta o terapia psicológica | Psicólogo | Consulta psicológica | Se factura: clave 85121608, unidad E48, IVA 16% |
| C018 Psicoterapia | Psicólogo | Psicoterapia | Se factura: clave 85121701, unidad E48, IVA 16% |
| C019 Consulta psiquiátrica | Médico con cédula | Consulta psiquiátrica de médico con cédula que la da y la factura | Se factura: clave 85121607, unidad E48, IVA Exento |
| C020 Sesión de fisioterapia | Fisioterapeuta | Sesión de fisioterapia | Se factura: clave 85122101, unidad E48, IVA 16% |
| C021 Rehabilitación deportiva | Fisioterapeuta | Rehabilitación deportiva | Se factura: clave 85122104, unidad E48, IVA 16% |
| C022 Sesión de terapia ocupacional | Fisioterapeuta | Terapia ocupacional | Se factura: clave 85122102, unidad E48, IVA 16% |
| C023 Sesión de terapia de lenguaje | Fisioterapeuta | Terapia de lenguaje descrita como logopedia | Se factura: clave 85121704, unidad E48, IVA 16% |
| C024 Consulta médica | Médico con cédula | Consulta médica | Se factura: clave 85121502, unidad E48, IVA Exento |
| C025 Visita a domicilio | Médico con cédula | Visita a domicilio | Se factura: clave 85121501, unidad E48, IVA Exento |
| C026 Consulta de seguimiento | Médico con cédula | Consulta de seguimiento | Se factura: clave 85121503, unidad E48, IVA Exento |
| C027 Consulta de especialidad | Médico con cédula | Consulta de dermatología | Se factura: clave 85121611, unidad E48, IVA Exento |
| C028 Consulta oftalmológica | Médico con cédula | Consulta oftalmológica | Se factura: clave 85121610, unidad E48, IVA Exento |
| C030 Consulta y tratamiento dental | Cirujano dentista con cédula | Consulta dental | Se factura: clave 85122001, unidad E48, IVA Exento |
| C031 Ortodoncia | Cirujano dentista con cédula | Ortodoncia | Se factura: clave 85122005, unidad E48, IVA Exento |
| C032 Cirugía maxilofacial | Cirujano dentista con cédula | Cirugía maxilofacial | Se factura: clave 85122004, unidad E48, IVA Exento |
| C033 Limpieza por higienista dental | Profesional sin título médico | Limpieza de higienista cobrada aparte: 16% | Se factura: clave 85122002, unidad E48, IVA 16% |
| C034 Examen de la vista | Optometrista | Examen de la vista como atención ordinaria | Se factura: clave 85121702, unidad E48, IVA 16% |
| C035 Lentes graduados (armazón y micas) | Optometrista | Lentes graduados, armazón y micas | Se factura: clave 42142901, unidad H87, IVA 16% |
| C036 Lentes de contacto graduados | Optometrista | Lentes de contacto graduados, por caja | Se factura: clave 42183065, unidad XBX, IVA 16% |
| C037 Servicios de enfermería (inyecciones, curaciones, cuidados en casa) | Enfermería | Aplicación de inyección | Se factura: clave 85101601, unidad E48, IVA 16% |
| C038 Análisis de sangre | Laboratorio privado | Biometría en laboratorio privado, cobrada aparte | Se factura: clave 85121801, unidad E48, IVA 16% |
| C039 Examen general de orina | Laboratorio privado | Examen de orina en laboratorio privado | Se factura: clave 85121805, unidad E48, IVA 16% |
| C040 Ultrasonido o rayos X | Médico con cédula | Ultrasonido con diagnóstico, con resolución documentada por administración | Se factura: clave 85121807, unidad E48, IVA Exento |
| C041 Aparatos de rehabilitación u órtesis | Fisioterapeuta | Andadera para rehabilitación | Se factura: clave 42211506, unidad H87, IVA 16% |
| C042 Aparato auditivo | Profesional sin título médico | Aparato auditivo | Se factura: clave 42211705, unidad H87, IVA 16% |

## Lo que no se debe poder facturar así (14)

| Concepto | Quién factura | Caso |
| --- | --- | --- |
| C002 Consulta podológica | Podólogo | Sin confirmar si es atención ordinaria: se pregunta una vez |
| C002 Consulta podológica | Podólogo | Pide exentarla: no basta su respuesta, se abre revisión |
| C007 Medicina de patente vendida aparte (ej. antimicótico) | Podólogo | Medicina sin identificar el producto |
| C012 Plan de alimentación o programa de control de peso | Nutriólogo | Plan de alimentación sin decir qué describe mejor lo que cobra |
| C013 Medición de composición corporal | Nutriólogo | Medición incluida en la consulta: no se cobra aparte |
| C013 Medición de composición corporal | Nutriólogo | Medición aparte sin resolución documentada |
| C014 Consulta de nutrición en línea | Nutriólogo | Consulta en línea a paciente en el extranjero |
| C024 Consulta médica | Profesional sin título médico | Consulta médica de quien no tiene título de médico: no se exenta |
| C024 Consulta médica | Médico con cédula | Consulta médica que presta otra persona o cobra una clínica |
| C027 Consulta de especialidad | Médico con cédula | Especialidad sin elegir cuál |
| C030 Consulta y tratamiento dental | Médico con cédula | Consulta dental de un médico (no cirujano dentista) |
| C033 Limpieza por higienista dental | Profesional sin título médico | Limpieza dentro de una consulta dental: no se factura aparte |
| C040 Ultrasonido o rayos X | Médico con cédula | Ultrasonido sin decir qué se cobra |
| C040 Ultrasonido o rayos X | Médico con cédula | Ultrasonido sin resolución documentada |

## Reglas (19)

| Regla | Cómo la aplica Fissa | Caso | Resultado esperado |
| --- | --- | --- | --- |
| R002 | Aplicada al facturar | Paciente con régimen de sueldos pide D01; una empresa no puede usar D01; nutriólogo sin cédula | D01 pasa; con la empresa se bloquea; sin cédula avisa que no será deducible |
| R003 | Aplicada al facturar | Paciente paga en efectivo y quiere deducir | PUE, forma 01 y aviso de que el efectivo impide la deducción |
| R004 | Aplicada al facturar | Paga con tarjeta de débito; otra se queda pendiente | PUE con 28; la pendiente va PPD con 99 y complemento a más tardar el día 5 del mes siguiente |
| R005 | Aplicada al facturar | Paciente en RESICO pide D01 y luego G03 | D01 se bloquea; G03 pasa con el aviso de RESICO |
| R006 | Aplicada al facturar | Psicóloga en actividades profesionales (612) le factura $580 a una empresa | Retención de 10% de ISR ($50) y dos tercios del IVA ($53.33): recibe $476.67 |
| R007 | Aplicada al facturar | Nutrióloga en RESICO (626) le factura $580 a una empresa | Retención de 1.25% de ISR ($6.25) |
| R008 | Aplicada al facturar | Consulta de nutrición y fruta vendida aparte en la misma factura | Dos renglones, cada uno con su clave, unidad e IVA |
| R009 | Aplicada al facturar | Un servicio con una unidad que no es de servicio | Se bloquea: los servicios van con E48 |
| R010 | Aplicada al facturar | Plantillas por par y un producto con una unidad que no es de venta | PR pasa; la otra unidad se bloquea |
| R011 | Aplicada al facturar | Venta que nadie pidió facturar | Público en general, uso S01, y entra a la factura global, cuyo XML pasa el esquema del SAT |
| R012 | Aplicada al facturar | Consulta médica de un médico con cédula que la presta y la factura | Exenta; sin título médico, o si la presta otra persona, no se exenta |
| R013 | Aplicada al facturar | XML de una consulta exenta y de una medicina a tasa 0% | Exento sin tasa ni importe; tasa 0 con TasaOCuota 0.000000 e importe en cero |
| R014 | Aplicada al facturar | Médico le factura una consulta exenta a una empresa | Retención de 10% de ISR y nada de IVA retenido |
| R015 | Solo aviso | Médico factura la consulta y una medicina vendida aparte | Consulta exenta y medicina al 0%, en renglones separados |
| R016 | Fuera del alcance | Una clínica S.A. de C.V. quiere darse de alta | Fuera del alcance: Fissa es para personas físicas (su RFC es de empresa) |
| R017 | Solo aviso | Paciente con discapacidad pide D02 | Pasa con el aviso del certificado de una institución pública |
| R018 | Aplicada al facturar | Venta de lentes graduados para deducir | Aviso para describir la graduación y del tope de $2,500 |
| R019 | Aplicada al facturar | Consultorio en la frontera norte con aviso y acuse, en 2026 | 8% de IVA; fuera de la franja o sin acuse, 16% |
| R020 | Aplicada al facturar | Cancelar una factura de 2026 de más de $1,000 | Plazo hasta abril de 2027, con aceptación del paciente; ya pagada en parcialidades, no |

## Errores

| Error | Dónde | Qué ve la persona |
| --- | --- | --- |
| RFC mal escrito (homoclave, fecha que no existe, incompleto) | Alta y paciente nuevo | El error en palabras junto al campo; no se guarda |
| Sello que ya venció | Al subir los sellos | «Este sello digital venció el …. Tramita uno nuevo en el portal del SAT.»; los sellos vigentes no se tocan |
| Sellos que vencieron después del alta | Al facturar | La vista previa lo dice y no deja timbrar |
| Timbre rechazado (el nombre no es el que tiene el SAT para ese RFC) | Al timbrar | La factura queda por timbrar, el folio se devuelve, un link lleva a corregir al paciente y «Timbrar ahora» la timbra con el folio que tocaba |
| Código postal que no existe, uso que no le toca a su régimen | Al timbrar | El rechazo del servicio en palabras |

El simulador solo revisa el nombre contra el SAT con los RFC de prueba que publica el SAT; con FacturAPI (bloque 11) esa revisión la hace el SAT con cualquier RFC.
