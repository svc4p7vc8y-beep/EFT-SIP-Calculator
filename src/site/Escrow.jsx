import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ArrowRight, ChevronDown, ShieldCheck, RotateCcw, Pause, Play } from "lucide-react";
import { asset } from "./data.js";

// The roof and wall lines are drawn once as the section comes into view.
function HouseOutline() {
  return (
    <svg className="escrow-house" viewBox="0 0 530 228" aria-hidden="true" fill="none" stroke="currentColor" strokeLinejoin="round">
      <defs>
        <pattern id="escrow-timber" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 0V5" opacity=".36" />
        </pattern>
        <linearGradient id="escrow-light" x1="0" y1="0" x2=".25" y2="1">
          <stop stopColor="#edc782" stopOpacity=".12" />
          <stop offset="1" stopColor="#ffcc73" stopOpacity=".65" />
        </linearGradient>
      </defs>
      <g strokeWidth=".75" opacity=".32">
        <path d="M3 179H80L212 207 485 173H525M17 171H76M407 192H499M109 208H157M389 201H428" />
        <path strokeDasharray="6 6" d="M87 210V91M213 222V85M445 188V65M146 26V10M356 30V5M42 109L491 64M27 57L400 11" />
        <path d="M35 109H50M87 91V78M438 71H452M213 213V224M30 179H43M480 173H493" />
      </g>
      <g className="escrow-structure">
        <path fill="url(#escrow-timber)" d="M87 175V103L146 41 213 96V201ZM213 201V96L445 74V170Z"/>
        <path d="M216 94L452 72 356 16 146 32M76 107L146 32 222 94V101L146 41 76 115Z" />
        <path d="M222 101L452 78V72M213 201V95M87 170L213 194 445 165M84 174V104M220 194V102M440 165V80"/>
        <path opacity=".65" d="M168 30L245 92M189 29L268 90M210 27L291 87M231 26L314 85M252 24L337 83M273 22L360 81M294 21L383 79M315 19L406 77M336 18L429 74"/>
        <g fill="#1c3635">
          <path d="M101 171V105L146 58 197 101V189ZM240 191V116L304 109V183ZM321 181V108L385 102V173ZM400 128V100L428 97V125Z"/>
        </g>
        <g className="escrow-windows" fill="url(#escrow-light)" stroke="none">
          <path d="M105 168V107L146 64 193 103V184ZM244 187V119L300 113V179ZM325 177V111L381 106V170ZM403 125V103L425 100V122Z"/>
        </g>
        <path d="M101 105L197 108M101 109L197 112M146 58V179M150 62V180M123 83V175M173 83V185M272 113V187M276 112V186M353 105V177M357 105V176M414 99V127"/>
        <path d="M87 175L58 180 187 208 213 201M58 180V185L187 214 213 206V201M187 208V214M213 206L445 174V170"/>
      </g>
      <path className="escrow-trace" pathLength="1" d="M58 180L87 175V104L76 115V107L146 32 356 16 452 72V78L445 79V170L213 201V95L146 41 87 104"/>
    </svg>
  );
}

// The 3.4 s house drawing finishes before the first payment step begins.
const escrowSteps = [
  { title: "Деньги на эскроу-счёте", copy: "Вы подписываете договор и вносите деньги на счёт эскроу." },
  { title: "Строительство", copy: "Мы строим дом. Деньги остаются в банке на вашем счёте." },
  { title: "Регистрация дома", copy: "Вы принимаете готовый дом и регистрируете право собственности." },
  { title: "Расчёт с подрядчиком", copy: "Банк получает подтверждение регистрации права и переводит оплату подрядчику." },
];

function PaymentScene({ step }) {
  return (
    <div className="escrow-path" aria-hidden="true">
      <div className="escrow-point">
        <svg viewBox="0 0 120 96">
          <path d="M14 83h89M31 88h49" opacity=".4" />
          {step < 3 ? <>
            <path d="M25 43V32q0-6 8-6h48v20" fill="#41695a" />
            <g className="escrow-notes" transform="rotate(-12 60 44)">
              <rect x="33" y="18" width="56" height="37" rx="4" fill="#b9db9f" stroke="#d5f2b8"/>
              <path d="M39 24h44v25H39z" stroke="#547557" />
              <circle cx="61" cy="36" r="9" fill="#638667" stroke="none"/>
            </g>
            <rect x="25" y="36" width="68" height="45" rx="7" fill="#375e53" />
            <path d="M72 42H34q-3 0-3 4v25q0 4 4 4h44" strokeDasharray="3 4" opacity=".7"/>
            <rect x="72" y="49" width="26" height="17" rx="5" fill="#203e38" stroke="#f6d58c"/>
            <circle cx="80" cy="57.5" r="2" fill="#f6d58c" stroke="none"/>
          </> : <g className="escrow-paper">
            <path d="M37 16h33l17 16v49H37z" fill="#345b50" />
            <path d="M70 16v16h17M47 41h28M47 48h23M47 55h27" />
            <path className="escrow-sign" pathLength="1" d="M45 69q19-21 9-2t9-3q-4 8 8 4" stroke="#f9db93"/>
            <g className="escrow-stamp">
              <circle cx="85" cy="70" r="15" fill="#c6e7a3" stroke="#daefb3"/>
              <path d="M78 70l5 5 9-10" stroke="#183d2d" strokeWidth="3"/>
            </g>
          </g>}
        </svg>
        Заказчик
      </div>
      <div className="escrow-point">
        <svg viewBox="0 0 120 96">
          <path d="M12 83h96M21 88h50" opacity=".4"/>
          <rect x="25" y="13" width="70" height="68" rx="9" fill="#486b60"/>
          <rect x="32" y="20" width="56" height="54" rx="4" fill="#112b2a"/>
          <path d="M40 29h40M40 66h40" stroke="#79968a"/>
          <g className="escrow-safe">
            <rect x="32" y="20" width="56" height="54" rx="4" fill="#294941"/>
            <path d="M80 39v16M31 30v7M31 57v7" strokeWidth="3.5"/>
            <g className="escrow-dial" stroke="#ffe3a7">
              <circle cx="57" cy="47" r="15"/>
              <path d="M57 34v26M46 41l22 12M46 53l22-12" />
              <circle cx="57" cy="47" r="5" fill="#f2cd88"/>
            </g>
          </g>
          <g className="escrow-lock" stroke="#c6ea9e">
            <path className="escrow-shackle" d="M82 65v-6a8 8 0 0 1 16 0v6" strokeWidth="3"/>
            <rect x="77" y="64" width="26" height="20" rx="4" fill="#bedea1"/>
            <path d="M90 72v5" stroke="#183d2d" strokeWidth="4"/>
          </g>
        </svg>
        Эскроу
      </div>
      <div className="escrow-point">
        <svg viewBox="0 0 120 96">
          <path d="M7 83h106M52 88h48" opacity=".5"/>
          <g className="escrow-build">
            <path d="M28 81V54l20-18 20 18h29v27Z" fill="#487263"/>
            <path d="M68 54v27M32 54l16-13 15 13" />
            <path className="escrow-glass" d="M36 79V56l12-10 12 10v23ZM74 60h17v14H74z" fill="#f5ce83" stroke="#ffde9b"/>
            <path d="M48 47v32M36 57h24M82 60v14" stroke="#355449"/>
          </g>
          <g className="escrow-roof">
            <path d="M22 53l26-22h31l24 22H68L48 36 25 56Z" fill="#263c38" stroke="#f9dc9d"/>
            <path d="M48 31l25 22M58 31l24 22M68 31l24 22" stroke="#b2ae89"/>
          </g>
          {step < 3 && <g className="escrow-crane" stroke="#f6d594">
            <path d="M11 82V20L16 4l5 16v62M11 80l10-12-10-12 10-12-10-12 10-12M4 20h87L16 4 4 14zM4 14h87v6" fill="#2d5049"/>
            <path className="escrow-hoist" d="M60 20v6l-12 5M60 26l16 5" strokeWidth="1.5"/>
          </g>}
          {step >= 3 && <g className="escrow-garden">
            <circle cx="86" cy="19" r="9" fill="#f8db93" stroke="none"/>
            <path d="M12 81V65m97 16V58" />
            <path d="M3 70l10-31 9 31ZM101 66l8-30 8 30Z" fill="#83a578" stroke="#b6d89a"/>
          </g>}
          {step === 4 && <path className="escrow-spark" stroke="#ffe1a1" d="M40 5v17m-8-9h16m13 4v9m-4-5h8M24 22v7m-3-3h6"/>}
        </svg>
        Подрядчик
      </div>
      <div className="escrow-coin">₽</div>
    </div>
  );
}

function EscrowStory() {
  const root = useRef(null);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [step, setStep] = useState(0);
  const [manual, setManual] = useState(false);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    function syncMotion() {
      setReduced(media.matches);
      if (media.matches) setStep(s => s || 1);
    }
    syncMotion();
    media.addEventListener("change", syncMotion);
    let inView = !window.IntersectionObserver;
    const syncVisibility = () => setVisible(inView && !document.hidden);
    const observer = window.IntersectionObserver && new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio >= .55;
      syncVisibility();
    }, { threshold: [0, .55] });
    observer?.observe(root.current);
    document.addEventListener("visibilitychange", syncVisibility);
    syncVisibility();
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", syncVisibility);
      media.removeEventListener("change", syncMotion);
    };
  }, []);

  const active = escrowSteps[step - 1];
  const last = step === escrowSteps.length;
  const replay = finished || (last && reduced);
  const Control = replay ? RotateCcw : reduced ? ArrowRight : paused ? Play : Pause;
  const label = replay ? "Повторить" : reduced ? "Дальше" : paused ? "Продолжить" : "Пауза";

  function advance() {
    setManual(false);
    if (last) setFinished(true);
    else setStep(step + 1);
  }

  function control() {
    if (replay) {
      setManual(false);
      setFinished(false);
      setStep(reduced ? 1 : 0);
      setPaused(false);
    } else if (reduced) advance();
    else setPaused(!paused);
  }

  return (
    <div ref={root} className="escrow-story" role="group" aria-label="Как проходит оплата через эскроу"
      data-step={step} data-manual={manual} data-running={visible && !paused && !reduced}>
      <div className="escrow-scene">
        {!step ? <HouseOutline /> : <>
          <PaymentScene step={step} />
          <div className="escrow-caption" key={step} aria-live={paused || reduced ? "polite" : "off"}>
            <strong>{active.title}</strong>
            <p>{active.copy}</p>
          </div>
        </>}
      </div>
      {!reduced && !finished && <span key={step} className="escrow-timer" onAnimationEnd={advance} />}
      <div className="escrow-controls">
        {escrowSteps.map(({title}, i) => (
          <button key={title} type="button" className="escrow-skip" aria-label={`Шаг ${i+1}. ${title}`}
            aria-current={step === i+1 ? "step" : undefined} data-complete={step > i+1 || finished}
            onClick={() => {
              setFinished(false);
              setStep(i + 1);
              setManual(true);
              setPaused(true);
            }} />
        ))}
        <button type="button" onClick={control} className="escrow-control">
          <Control size={15} aria-hidden="true" />{label}
        </button>
      </div>
    </div>
  );
}

export default function Escrow() {
  return (
    <section className="escrow-section section" id="escrow" data-reveal aria-labelledby="escrow-title">
      <div className="escrow-card">
        <div className="escrow-copy">
          <span className="section-number"><ShieldCheck size={19} aria-hidden="true" /> Безопасные расчёты</span>
          <h2 id="escrow-title">Строительство через <span>эскроу-счёт</span></h2>
          <p>Деньги остаются в банке, пока мы строим дом. Для расчёта нужно подтвердить регистрацию вашего права собственности.</p>
          <details className="escrow-details">
            <summary>Как это работает <ChevronDown size={18} aria-hidden="true" /></summary>
            <ol>
              <li><strong>Обсудим проект.</strong> До заключения договора уточним, подходит ли эскроу для выбранной комплектации.</li>
              <li><strong>Внесёте деньги на счёт эскроу.</strong> Пока идёт строительство, подрядчик не может воспользоваться этими деньгами.</li>
              <li><strong>Примете дом.</strong> После завершения строительства вы регистрируете право собственности на дом.</li>
              <li><strong>Банк проведёт расчёт.</strong> Получив подтверждение регистрации, банк перечислит деньги подрядчику или направит их на погашение его кредита по условиям договора.</li>
            </ol>
            <a href="https://domrfbank.ru/escrow/" target="_blank" rel="noopener noreferrer">
              Условия счёта на сайте Банка ДОМ.РФ <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </details>
        </div>
        <EscrowStory />
        <img className="escrow-mark" src={asset("escrow-domrf-logo.png")} alt="Сбер и Банк ДОМ.РФ" width="415" height="340" />
      </div>
    </section>
  );
}
