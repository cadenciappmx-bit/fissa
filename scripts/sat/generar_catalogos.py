"""Genera los catálogos del SAT que usa Fissa a partir del Excel oficial del Anexo 20 (catCFDI).

Descarga el archivo vigente desde
http://omawww.sat.gob.mx/tramitesyservicios/Paginas/anexo_20.htm  («Catálogos CFDI versión 4.0»)
y corre:

    pip install xlrd
    python3 -I scripts/sat/generar_catalogos.py catCFDI_V_4_AAAAMMDD.xls

Escribe:
  data/sat/codigos-postales.txt  CP|estado|municipio|franja  (franja: 0 no, 1 norte, 2 sur)
  data/sat/catalogos.json        estados, municipios, regímenes, usos de CFDI y formas de pago

Repite esto cuando el SAT publique una revisión (en particular, cada año para la franja fronteriza).
"""

import json
import os
import sys

import xlrd

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SALIDA = os.path.join(RAIZ, "data", "sat")


def texto(v):
    if isinstance(v, float):
        return str(int(v)) if v == int(v) else str(v)
    return str(v).strip()


def filas(hoja, encabezado):
    """Filas de datos debajo de la fila cuyo primer valor es `encabezado`."""
    inicio = None
    for r in range(hoja.nrows):
        if texto(hoja.cell_value(r, 0)) == encabezado:
            inicio = r + 1
            break
    if inicio is None:
        raise SystemExit(f"No encontré el encabezado {encabezado!r} en {hoja.name}")
    for r in range(inicio, hoja.nrows):
        v = [hoja.cell_value(r, c) for c in range(hoja.ncols)]
        if texto(v[0]):
            yield v


def main(ruta):
    libro = xlrd.open_workbook(ruta, on_demand=True)
    version = os.path.splitext(os.path.basename(ruta))[0]

    estados = {texto(v[0]): texto(v[2]) for v in filas(libro.sheet_by_name("c_Estado"), "c_Estado") if texto(v[1]) == "MEX"}

    municipios = {}
    for v in filas(libro.sheet_by_name("C_Municipio"), "c_Municipio"):
        municipios[f"{texto(v[1])}-{texto(v[0]).zfill(3)}"] = texto(v[2])

    lineas = []
    for nombre in libro.sheet_names():
        if not nombre.startswith("c_CodigoPostal"):
            continue
        for v in filas(libro.sheet_by_name(nombre), "c_CodigoPostal"):
            cp, edo, mun, franja = texto(v[0]), texto(v[1]), texto(v[2]), texto(v[4]) or "0"
            if not cp.isdigit():
                continue  # fila de subtítulos (huso horario)
            if texto(v[6]):
                continue  # con fecha de fin de vigencia
            mun = mun.zfill(3) if mun else ""
            if mun and f"{edo}-{mun}" not in municipios:
                mun = ""
            lineas.append(f"{cp.zfill(5)}|{edo}|{mun}|{franja}")
    lineas.sort()

    regimenes = [
        {"clave": texto(v[0]), "descripcion": texto(v[1]), "fisica": texto(v[2]) == "Sí", "moral": texto(v[3]) == "Sí"}
        for v in filas(libro.sheet_by_name("c_RegimenFiscal"), "c_RegimenFiscal")
        if not texto(v[5])
    ]
    usos = [
        {
            "clave": texto(v[0]),
            "descripcion": texto(v[1]),
            "fisica": texto(v[2]) == "Sí",
            "moral": texto(v[3]) == "Sí",
            "regimenes": [r.strip() for r in texto(v[6]).split(",") if r.strip()],
        }
        for v in filas(libro.sheet_by_name("c_UsoCFDI"), "c_UsoCFDI")
        if texto(v[0]) and not texto(v[5])
    ]
    formas = [
        {"clave": texto(v[0]).zfill(2), "descripcion": texto(v[1]), "bancarizado": texto(v[2]) == "Sí"}
        for v in filas(libro.sheet_by_name("c_FormaPago"), "c_FormaPago")
        if not texto(v[13])
    ]

    os.makedirs(SALIDA, exist_ok=True)
    with open(os.path.join(SALIDA, "codigos-postales.txt"), "w", encoding="utf-8") as f:
        f.write(f"# {version} · CP|estado|municipio|franja (0 no, 1 norte, 2 sur)\n")
        f.write("\n".join(lineas) + "\n")
    with open(os.path.join(SALIDA, "catalogos.json"), "w", encoding="utf-8") as f:
        json.dump(
            {
                "fuente": f"SAT, Anexo 20, {version}",
                "estados": estados,
                "municipios": municipios,
                "regimenes": regimenes,
                "usosCfdi": usos,
                "formasPago": formas,
            },
            f,
            ensure_ascii=False,
            indent=1,
        )
    norte = sum(1 for l in lineas if l.endswith("|1"))
    sur = sum(1 for l in lineas if l.endswith("|2"))
    print(f"{len(lineas)} códigos postales ({norte} franja norte, {sur} franja sur), {len(municipios)} municipios,")
    print(f"{len(regimenes)} regímenes, {len(usos)} usos de CFDI, {len(formas)} formas de pago.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
