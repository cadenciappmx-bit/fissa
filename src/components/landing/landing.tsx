// Landing pública de Fissa: diseño aprobado (Fissa_para_Claude_Landing). Lo estático se arma en el servidor;
// lo que cambia con la profesión o responde a clics está en ./interactivo.
import Image from "next/image";
import Link from "next/link";
import "./landing.css";
import type { Slug } from "./datos";
import * as I from "./iconos";
import { BloqueFiscal, BotonAbrir, Calculadora, Demo, Pestanas, ProveedorLanding, TextoPerfil, VisualHero } from "./interactivo";
import { interLanding, logo, soraLanding } from "./recursos";

const PREGUNTAS = [
  ["¿Hay prueba gratis?", "Sí: 30 días gratis desde que creas tu cuenta, con hasta 30 facturas, sin tarjeta y sin pagar nada. Te avisamos cuántos días y facturas te quedan; al terminar, tu cuenta y tus facturas se quedan y para seguir facturando pagas $199 al mes por transferencia."],
  ["¿Qué necesito para empezar a facturar?", "Para la demo basta con elegir tu profesión. Para emitir facturas reales necesitas configurar tus datos fiscales, tu consultorio y tus sellos digitales."],
  ["¿Puedo facturar servicios y productos juntos?", "Sí. Agrega cada servicio y producto por separado y revisa el IVA sugerido en cada renglón antes de emitir la factura."],
  ["¿Cómo me comparte sus datos el paciente?", "Le envías un enlace para que capture sus datos fiscales o cargue su constancia. Para su próxima visita puedes elegirlo desde tu directorio."],
  ["¿Fissa hace mis declaraciones de impuestos?", "Fissa te ayuda a facturar y consultar tu resumen del mes. Las declaraciones y la revisión de casos particulares quedan en manos tuyas y de tu contador."],
  ["¿Puedo usar Fissa desde el celular?", "Sí, puedes abrir Fissa en el navegador de tu celular o computadora."],
] as const;

const INCLUYE = ["Catálogo según tu profesión", "Enlace para recibir datos fiscales", "Facturación y envío de PDF y XML", "Resumen mensual de ingresos e IVA"];

export function Landing({ inicial, personalizado }: { inicial: Slug; personalizado: boolean }) {
  return (
    <div className={`landing ${soraLanding.variable} ${interLanding.variable}`} id="inicio">
      <ProveedorLanding inicial={inicial} personalizado={personalizado}>
        <header className="wrap">
          <a href="#inicio">
            <Image className="logo" alt="fissa" src={logo} unoptimized loading="eager" />
          </a>
          <nav>
            <a href="#demo">Cómo funciona</a>
            <BotonAbrir tipo="prof">
              Profesiones <I.ChevronAbajo />
            </BotonAbrir>
            <a href="#precio">Precio</a>
            <a href="#faq">Preguntas</a>
          </nav>
          <div className="tools">
            <Link href="/entrar">Entrar</Link>
            <BotonAbrir tipo="signup" className="btn">
              Crear cuenta <I.FlechaDiagonal />
            </BotonAbrir>
            <BotonAbrir tipo="menu" className="mobile" aria-label="Abrir menú">
              <I.Menu />
            </BotonAbrir>
          </div>
        </header>
        <main>
          <div className="wrap hero">
            <div className="intro">
              <div className="eyebrow" id="eyebrow">
                <TextoPerfil campo="eyebrow" />
              </div>
              <h1>
                Factura antes de <span>la siguiente cita.</span>
              </h1>
              <p id="pitch">
                <TextoPerfil campo="pitch" />
              </p>
              <div className="actions">
                <a className="btn" id="try" href="#demo">
                  <I.Reproducir /> Probar la demo
                </a>
                <a className="link" href="#precio">
                  Ver precio <I.FlechaAbajo />
                </a>
              </div>
              <div className="micro">
                <I.CirculoPalomita /> Demo sin registro <i></i> 30 días gratis, sin tarjeta <i></i> $199 MXN al mes
              </div>
            </div>
            <VisualHero />
          </div>

          <section className="picker" id="profesiones">
            <div className="wrap">
              <div className="spread">
                <h2>¿Cuál es tu profesión?</h2>
                <BotonAbrir tipo="prof" className="link">
                  Ver todas <I.FlechaDerecha />
                </BotonAbrir>
              </div>
              <Pestanas />
            </div>
          </section>

          <section id="demo" className="wrap demo">
            <Demo />
          </section>

          <section className="tax">
            <BloqueFiscal />
          </section>

          <section id="precio" className="wrap price">
            <div>
              <div className="eyebrow">Un solo plan</div>
              <h2>
                Tu consultorio, <span>en orden.</span>
              </h2>
              <p>Un precio mensual por profesional. Agrega a otro profesional del mismo consultorio por $99 MXN al mes.</p>
              <ul>
                {INCLUYE.map((x) => (
                  <li key={x}>
                    <I.Palomita />{" " + x}
                  </li>
                ))}
              </ul>
            </div>
            <div className="plan">
              <b>Fissa individual</b>
              <div className="cost">
                $199 <small>MXN / mes</small>
              </div>
              <p>1 profesional</p>
              <hr />
              <Calculadora />
              <BotonAbrir tipo="signup" className="btn">
                Crear mi cuenta <I.FlechaDerecha />
              </BotonAbrir>
              <small>30 días gratis, sin tarjeta. Uso justo de 300 facturas al mes por profesional.</small>
            </div>
          </section>

          <section id="faq">
            <div className="wrap">
              <h2>Preguntas frecuentes</h2>
              <div className="faqs">
                {PREGUNTAS.map(([q, a]) => (
                  <details key={q}>
                    <summary>{q}</summary>
                    <p>{a}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>

          <section className="close wrap">
            <h2>
              ¿Todo listo para tu <span>próxima consulta?</span>
            </h2>
            <BotonAbrir tipo="signup" className="btn">
              Crear mi cuenta <I.FlechaDerecha />
            </BotonAbrir>
          </section>
        </main>
        <footer className="wrap">
          <a href="#inicio">
            <Image alt="fissa" className="logo" src={logo} unoptimized />
          </a>
          {/* En lugar del aviso de la maqueta, los documentos legales reales del sitio. */}
          {/* div con role, no <nav>: las reglas del diseño para nav (ocultarlo en celular) son las del menú. */}
          <div className="legales" role="navigation" aria-label="Documentos legales">
            <Link href="/privacidad">Aviso de privacidad</Link>
            <Link href="/terminos">Términos de uso</Link>
          </div>
          <a href="#inicio" className="link">
            Volver arriba <I.FlechaArriba />
          </a>
        </footer>
      </ProveedorLanding>
    </div>
  );
}
