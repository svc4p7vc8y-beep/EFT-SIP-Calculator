import { seamPeriod } from "./river-roof.js";

// One fold in section: cast shadow, upstand, reflected sky and flat pan.
function Fold({ id, count }) {
  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" spreadMethod="repeat"
      {...seamPeriod(count)}>
      <stop stopColor="var(--fold)" />
      <stop offset=".09" stopColor="var(--fold)" />
      <stop offset=".205" stopColor="var(--glint)" />
      <stop offset=".245" stopColor="var(--glint)" />
      <stop offset=".374" stopColor="var(--pan)" />
      <stop offset=".76" stopColor="var(--steel)" />
      <stop offset=".84" stopColor="var(--pan)" />
      <stop offset=".97" stopColor="var(--fold)" />
      <stop offset="1" stopColor="var(--fold)" />
    </linearGradient>
  );
}

const slope = "M782 450L920 395 1302 316 1092 419Z";
const wing = "M1488 439L1575 463 1488 460Z";

export default function RiverRoof({ light }) {
  return (
    <svg className="river-finish" data-light={light} viewBox="0 0 1672 941"
      aria-hidden="true" fill="none" strokeLinejoin="round">
      <defs>
        <Fold id="eft-fold" count={20} />
        <Fold id="eft-fold-small" count={10} />
        <linearGradient id="eft-wing" gradientUnits="userSpaceOnUse" spreadMethod="repeat"
          x1="1488" y1="439" x2="1486.48" y2="444.58">
          <stop stopColor="var(--fold)" />
          <stop offset=".18" stopColor="var(--pan)" />
          <stop offset=".75" stopColor="var(--steel)" />
          <stop offset="1" stopColor="var(--fold)" />
        </linearGradient>
        <linearGradient id="eft-sky-reflection" gradientUnits="userSpaceOnUse"
          x1="818" y1="408" x2="1294" y2="373">
          <stop stopColor="#0b101d" stopOpacity=".62" />
          <stop offset=".27" stopColor="#101521" stopOpacity=".25" />
          <stop offset=".47" stopColor="#141725" stopOpacity=".07" />
          <stop offset=".67" stopColor="var(--glint)" stopOpacity=".18" />
          <stop offset=".93" stopColor="#040812" stopOpacity=".21" />
          <stop offset="1" stopColor="#030615" stopOpacity=".48" />
        </linearGradient>
        <linearGradient id="eft-ridge" gradientUnits="userSpaceOnUse"
          x1="920" y1="395" x2="1302" y2="316">
          <stop stopColor="var(--steel)" />
          <stop offset=".56" stopColor="var(--glint)" />
          <stop offset=".64" stopColor="var(--pan)" />
          <stop offset=".74" stopColor="var(--glint)" />
          <stop offset="1" stopColor="var(--steel)" />
        </linearGradient>
      </defs>
      {/* Keep one opaque sheet above the drawing, pencil plate and photograph.
          Only the light on the metal changes during the dissolve. */}
      <g className="roof-skin">
        <path d={slope} fill="url(#eft-fold)" className="roof-large" />
        <path d={slope} fill="url(#eft-fold-small)" className="roof-small" />
        <path d={slope} fill="url(#eft-sky-reflection)" />
        <path d="M782 450L1092 419 1302 316" stroke="var(--fold)" strokeWidth="5" />
        <path d="M782 449L1092 418 1302 315" stroke="var(--steel)" strokeWidth="1.6" />
        <path d="M782 450L920 395 1302 316" stroke="var(--fold)" strokeWidth="4" />
        <path d="M782 449L920 394 1302 315" stroke="url(#eft-ridge)" strokeWidth="1.8" />
        <path d="M1092 419L1302 316" stroke="url(#eft-ridge)" opacity=".55" />
      </g>
      <g className="roof-wing">
        <path d={wing} fill="url(#eft-wing)" />
        <path d={wing} fill="#071125" opacity=".19" />
        <path d="M1489 439L1575 463" stroke="var(--glint)" />
        <path d="M1488 460L1575 463" stroke="var(--fold)" strokeWidth="2" />
        <path d="M1302 316L1491 434" stroke="var(--fold)" strokeWidth="5" />
        <path d="M1302 315L1491 433" stroke="var(--steel)" strokeWidth="1.6" />
      </g>
    </svg>
  );
}
