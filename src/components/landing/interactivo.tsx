"use client";

// Lo interactivo de la landing: la profesión elegida (que cambia foto, concepto, precio del ejemplo, demo y bloque
// fiscal), la demo del celular, la calculadora y el cuadro de diálogo. La demo es solo de pantalla: no llama al SAT,
// no emite CFDI, no manda correos, no guarda pacientes y no cobra.
import Image from "next/image";
import Link from "next/link";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  FORMAS_DE_PAGO,
  PERFILES,
  SLUGS,
  nombreEnMinusculas,
  perfil,
  pestanas,
  textos,
  totalMensual,
  urlRegistro,
  type FormaDePago,
  type Slug,
} from "./datos";
import * as I from "./iconos";
import { MarcoTelefono } from "./telefono";
import { CALIDAD, fotoDe, logo, objetoDe } from "./recursos";

export type TipoDialogo = "prof" | "menu" | "sources" | "signup";

type Estado = {
  slug: Slug;
  personalizado: boolean;
  /** Sube cada vez que se elige una profesión: la demo vuelve a empezar. */
  seleccion: number;
  elegir: (slug: Slug) => void;
  abrir: (tipo: TipoDialogo) => void;
};

const Contexto = createContext<Estado | null>(null);
function useLanding() {
  const c = use(Contexto);
  if (!c) throw new Error("Falta <ProveedorLanding>");
  return c;
}

export function ProveedorLanding({ inicial, personalizado: personalizadoInicial, children }: { inicial: Slug; personalizado: boolean; children: ReactNode }) {
  const [slug, setSlug] = useState<Slug>(inicial);
  const [personalizado, setPersonalizado] = useState(personalizadoInicial);
  const [seleccion, setSeleccion] = useState(0);
  const [dialogo, setDialogo] = useState<TipoDialogo | null>(null);
  const ref = useRef<HTMLDialogElement>(null);

  const elegir = useCallback((k: Slug) => {
    setSlug(k);
    setPersonalizado(true);
    setSeleccion((n) => n + 1);
    // Deja la profesión en la dirección (enlace de campaña ?profesion=…#demo), sin perder otros parámetros.
    const params = new URLSearchParams(window.location.search);
    params.set("profesion", k);
    try {
      window.history.replaceState(null, "", "?" + params.toString() + "#demo");
    } catch {}
    ref.current?.close();
    document.getElementById("demo")?.scrollIntoView();
  }, []);

  const abrir = useCallback((tipo: TipoDialogo) => setDialogo(tipo), []);

  useEffect(() => {
    const d = ref.current;
    if (!d || !dialogo) return;
    if (!d.open) d.showModal();
    d.scrollTop = 0;
  }, [dialogo]);

  const valor = useMemo(() => ({ slug, personalizado, seleccion, elegir, abrir }), [slug, personalizado, seleccion, elegir, abrir]);

  return (
    <Contexto value={valor}>
      {children}
      <dialog
        id="modal"
        ref={ref}
        // El evento «close» llega en una tarea aparte: si para entonces ya se abrió otro cuadro, no se borra su contenido.
        onClose={(e) => {
          if (!e.currentTarget.open) setDialogo(null);
        }}
        onClick={(e) => {
          const d = e.currentTarget;
          // Clic fuera del cuadro (en el fondo): se cierra.
          if (e.target === d) {
            const r = d.getBoundingClientRect();
            if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
          }
          // Un enlace dentro del cuadro (secciones, fuentes, entrar, registro) lo cierra.
          if ((e.target as HTMLElement).closest("a")) d.close();
        }}
      >
        <div className="spread">
          <Image className="logo" alt="fissa" src={logo} unoptimized />
          <button id="dismiss" aria-label="Cerrar" onClick={() => ref.current?.close()}>
            <I.Cerrar />
          </button>
        </div>
        <div id="bodyModal">{dialogo && <ContenidoDialogo key={dialogo} tipo={dialogo} />}</div>
      </dialog>
    </Contexto>
  );
}

/** Botón que abre un cuadro del diseño (profesiones, menú, fundamento o registro). */
export function BotonAbrir({ tipo, className, id, children, ...resto }: { tipo: TipoDialogo; className?: string; id?: string; children: ReactNode; "aria-label"?: string }) {
  const { abrir } = useLanding();
  return (
    <button className={className} id={id} onClick={() => abrir(tipo)} {...resto}>
      {children}
    </button>
  );
}

function ContenidoDialogo({ tipo }: { tipo: TipoDialogo }) {
  const { slug, elegir, abrir } = useLanding();
  // Solo las profesiones que Fissa permite activar al crear la cuenta (Veterinaria no está en su catálogo).
  const activables = SLUGS.filter((k) => perfil(k).clave);
  const [registro, setRegistro] = useState<Slug | "">(perfil(slug).clave ? slug : "");

  if (tipo === "prof")
    return (
      <>
        <h3>Elige tu profesión</h3>
        <p>Explora una factura de ejemplo con tus servicios.</p>
        <div className="all">
          {SLUGS.map((k) => (
            <button key={k} className={slug === k ? "active" : ""} onClick={() => elegir(k)}>
              {PERFILES[k].name}
            </button>
          ))}
        </div>
      </>
    );
  if (tipo === "menu")
    return (
      <>
        <h3>Explora Fissa</h3>
        <a className="link" href="#demo">Cómo funciona</a>
        <button className="link" onClick={() => abrir("prof")}>Profesiones</button>
        <a className="link" href="#precio">Precio</a>
        <a className="link" href="#faq">Preguntas</a>
        <Link className="btn" href="/entrar">Entrar</Link>
      </>
    );
  if (tipo === "sources")
    return (
      <>
        <h3>Fundamento del ejemplo</h3>
        <p>La Ley del IVA establece la tasa general para servicios independientes y señala los requisitos de la exención de servicios profesionales de medicina.</p>
        <a className="link" target="_blank" rel="noopener" href="https://www.diputados.gob.mx/LeyesBiblio/pdf/LIVA.pdf">
          LIVA · Art. 1 y art. 15, fr. XIV <I.Externo />
        </a>
        <a className="link" target="_blank" rel="noopener" href="https://wwwmat.sat.gob.mx/articulo/74462/articulo-41">
          Reglamento del IVA · Art. 41 <I.Externo />
        </a>
        <br />
        <br />
        <small>Confirma las condiciones particulares de tu actividad con tu contador.</small>
      </>
    );
  // Registro: lleva al registro real de Fissa con la profesión preseleccionada.
  return (
    <>
      <h3>Configura tu consultorio</h3>
      <p>Elige la profesión con la que empezarías a facturar.</p>
      <label htmlFor="profSelect">Profesión</label>
      <select id="profSelect" value={registro} onChange={(e) => setRegistro(e.target.value as Slug)}>
        {!registro && (
          <option value="" disabled>
            Elige tu profesión
          </option>
        )}
        {activables.map((k) => (
          <option key={k} value={k}>
            {PERFILES[k].name}
          </option>
        ))}
      </select>
      <Link className="btn" id="continue" href={urlRegistro(registro || null)}>
        Continuar <I.FlechaDerecha />
      </Link>
    </>
  );
}

// ── Primera pantalla ──

export function TextoPerfil({ campo }: { campo: "eyebrow" | "pitch" }) {
  const { slug, personalizado } = useLanding();
  return <>{textos(slug, personalizado)[campo]}</>;
}

export function VisualHero() {
  const { slug } = useLanding();
  const s = perfil(slug);
  return (
    <div className="visual">
      <Image
        id="heroPic"
        src={fotoDe(slug)}
        alt="Profesional de la salud en su consultorio usando Fissa en el celular"
        sizes="(max-width: 850px) 89vw, 570px"
        quality={CALIDAD}
        loading="eager"
        fetchPriority="high"
      />
      <div className="ray">
        <svg width="78" height="73" viewBox="0 0 78 73" fill="none" stroke="#0b6e5b" strokeLinecap="round" strokeWidth="6">
          <path d="M13 39 9 12 M34 42Q42 25 54 8 M49 59 73 50" />
        </svg>
      </div>
      <div className="receipt">
        <div className="row">
          <b className="status"><I.Palomita /></b>
          <div>
            <strong>Factura enviada</strong>
            <small>PDF y XML por correo</small>
          </div>
        </div>
        <div className="pair">
          <span id="concept">{s.item}</span>
          <b id="amount">{s.price}</b>
        </div>
      </div>
    </div>
  );
}

// ── Selector de profesiones ──

export function Pestanas() {
  const { slug, elegir } = useLanding();
  return (
    <div className="tabs" id="tabs">
      {pestanas(slug).map((k) => (
        <button key={k} aria-pressed={slug === k} onClick={() => elegir(k)}>
          <Image alt="" src={objetoDe(k)} sizes="(max-width: 530px) 66px, 88px" quality={CALIDAD} />
          {PERFILES[k].name}
        </button>
      ))}
    </div>
  );
}

// ── Demo interactiva ──

const PASOS = [
  { t: "Recibe los datos fiscales", p: "Comparte un enlace para que tu paciente complete sus datos o suba su constancia." },
  { t: "Elige qué vas a facturar", p: "Tu catálogo ya incluye servicios frecuentes. Puedes agregar productos en la misma factura." },
  { t: "Revisa y envía", p: "Confirma el pago y el IVA de cada concepto. Envía el PDF y el XML por correo." },
];

export function Demo() {
  const { slug, seleccion } = useLanding();
  // Cada vez que se elige una profesión, la demo vuelve al primer paso (como en el diseño).
  return <DemoInterna key={`${slug}-${seleccion}`} slug={slug} />;
}

function DemoInterna({ slug }: { slug: Slug }) {
  const [step, setStep] = useState(0);
  const [pay, setPay] = useState<FormaDePago>("Transferencia");
  return (
    <>
      <div className="story">
        <div className="eyebrow">Demo interactiva</div>
        <h2>
          Así de fácil es <span>facturar con Fissa.</span>
        </h2>
        <BotonAbrir tipo="prof" className="change">
          <span id="pick">{perfil(slug).name}</span>
          <I.ChevronAbajo />
        </BotonAbrir>
        <div id="steps">
          {PASOS.map((x, i) => (
            <div key={x.t} className={i === Math.min(step, 2) ? "active" : undefined}>
              <i>{i + 1}</i>
              <div>
                <strong>{x.t}</strong>
                <p>{x.p}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="stage">
        <div className="phone">
          <MarcoTelefono />
          <div className="phone-screen">
            <div className="topline">
              <Image src={logo} alt="fissa" unoptimized />
              <span>DEMO</span>
            </div>
            <div id="flow" aria-live="polite">
              <PasoDemo slug={slug} step={step} pay={pay} setPay={setPay} ir={setStep} />
            </div>
          </div>
        </div>
        <small>Datos ficticios · Sin timbrado ni envío real</small>
      </div>
    </>
  );
}

function PasoDemo({ slug, step, pay, setPay, ir }: { slug: Slug; step: number; pay: FormaDePago; setPay: (p: FormaDePago) => void; ir: (n: number) => void }) {
  const s = perfil(slug);
  const siguiente = (t: string) => (
    <button className="btn" id="next" onClick={() => ir(step + 1)}>
      {t} <I.FlechaDerecha />
    </button>
  );
  const volver = (
    <button className="link" id="back" onClick={() => ir(step - 1)}>
      Volver
    </button>
  );
  const servicio = (
    <div className="summary">
      <div className="spread">
        <b>{s.item}</b>
        <strong>{s.price}</strong>
      </div>
      <small>IVA sugerido · {s.iva}</small>
    </div>
  );
  if (step === 0)
    return (
      <>
        <h3>Nueva factura</h3>
        <div className="summary">
          <small>{s.label}</small>
          <b>{s.pt}</b>
          <small>✓ Datos fiscales recibidos por enlace</small>
        </div>
        <p>Elige un concepto de tu catálogo de {nombreEnMinusculas(slug)}.</p>
        {siguiente(s.item)}
      </>
    );
  if (step === 1)
    return (
      <>
        <h3>Forma de pago</h3>
        {servicio}
        <p>¿Cómo te pagaron?</p>
        <div className="choices">
          {FORMAS_DE_PAGO.map((x) => (
            <button key={x} data-pay={x} aria-pressed={pay === x} onClick={() => setPay(x)}>
              {pay === x ? <I.CirculoPalomita /> : <I.Circulo />}
              {x}
            </button>
          ))}
        </div>
        {siguiente("Revisar factura")}
        {volver}
      </>
    );
  if (step === 2)
    return (
      <>
        <h3>Revisa tu factura</h3>
        <div className="spread">
          <small>{s.label}</small>
          <b>{s.pt}</b>
        </div>
        {servicio}
        <div className="spread">
          <small>Pago</small>
          <b>{pay}</b>
        </div>
        <p>El importe es el total del ejemplo. Esta demo simula el envío por correo.</p>
        {siguiente("Simular envío")}
        {volver}
      </>
    );
  return (
    <div className="done">
      <b className="status"><I.Palomita /></b>
      <h3>¡Factura enviada!</h3>
      <p>Así recibiría {s.pt} su PDF y XML por correo.</p>
      {servicio}
      <BotonAbrir tipo="signup" className="btn">
        Crear mi cuenta <I.FlechaDerecha />
      </BotonAbrir>
      <button className="link" id="reset" onClick={() => ir(0)}>
        <I.Repetir /> Repetir demo
      </button>
    </div>
  );
}

// ── Bloque fiscal ──

export function BloqueFiscal() {
  const { slug } = useLanding();
  const t = textos(slug, true);
  return (
    <div className="wrap">
      <div>
        <div className="eyebrow">
          El IVA en <span id="taxname">{nombreEnMinusculas(slug)}</span>
        </div>
        <h2 id="question">{t.question}</h2>
        <p id="answer">{t.answer}</p>
        <p className="condition" id="condition">{t.condition}</p>
        <BotonAbrir tipo="sources" className="link" id="sourceBtn">
          Ver fundamento fiscal <I.FlechaDiagonal />
        </BotonAbrir>
      </div>
      {/* Sin reducir: así conserva su tamaño natural, del que depende el acomodo del diseño. */}
      <Image alt="" id="object" src={objetoDe(slug)} unoptimized />
    </div>
  );
}

// ── Calculadora del plan ──

export function Calculadora() {
  const [count, setCount] = useState(1);
  return (
    <>
      <div className="spread">
        <label htmlFor="count">Profesionales</label>
        <div className="quantity">
          <button id="minus" aria-label="Quitar profesional" disabled={count === 1} onClick={() => setCount((n) => Math.max(1, n - 1))}>
            <I.Menos />
          </button>
          <output id="count">{count}</output>
          <button id="plus" aria-label="Agregar profesional" onClick={() => setCount((n) => n + 1)}>
            <I.Mas />
          </button>
        </div>
      </div>
      <div className="spread">
        <span>Total mensual</span>
        <strong id="total" aria-live="polite">{totalMensual(count)}</strong>
      </div>
    </>
  );
}
