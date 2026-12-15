import { ArrowUpRight, ChevronDown, ShieldCheck } from "lucide-react";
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

export default function Escrow() {
  return (
    <section className="escrow-section section" id="escrow" data-reveal aria-labelledby="escrow-title">
      <div className="escrow-card">
        <div className="escrow-copy">
          <span className="section-number"><ShieldCheck size={19} aria-hidden="true" /> Безопасные расчёты</span>
          <h2 id="escrow-title">Строительство через <span>эскроу-счёт</span></h2>
          <p>Деньги хранятся в банке. Подрядчик получит их после выполнения условий договора.</p>
          <details className="escrow-details">
            <summary>Как это работает <ChevronDown size={18} aria-hidden="true" /></summary>
            <ol>
              <li><strong>Обсудим проект.</strong> До заключения договора уточним, подходит ли эскроу для выбранной комплектации.</li>
              <li><strong>Откроете счёт в банке.</strong> Средства размещаются на нём на условиях банка и договора.</li>
              <li><strong>Дом построен.</strong> Банк перечисляет средства подрядчику после выполнения предусмотренных условий.</li>
            </ol>
            <a href="https://domrfbank.ru/escrow/" target="_blank" rel="noopener noreferrer">
              Условия счёта на сайте Банка ДОМ.РФ <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </details>
        </div>
        <HouseOutline />
        <img className="escrow-mark" src={asset("escrow-domrf-logo.png")} alt="Сбер и Банк ДОМ.РФ" width="415" height="340" />
      </div>
    </section>
  );
}
