import { rafterRun } from "./river-roof.js";

const bays = 14;

// The local x axis follows the timber, with a plumb cut at either end.
// Draw the same section at each station, including the two verge rafters.
function Rafter({ index, run = rafterRun(index, bays) }) {
  const [x, y, a, b] = run;
  const scale = .76 + .24 * index / bays;
  const width = 6 * scale;
  const depth = 11 * scale;
  const overhang = width * 200 / (a - x);
  const rise = (width * (b-y)/(a-x) + .5) / scale;
  const knot = 32 + (index * 47) % 133;
  return (
    <g>
      <g transform={`matrix(${(a-x)/200} ${(b-y)/200} 0 ${scale} ${x} ${y})`}>
        <rect width="200" height="11" fill="url(#timber-side)" />
        <path d="M0 10.7H200" stroke="#43210e" strokeWidth="1.1" />
        <path d={`M0 0H200l-${overhang} ${rise}H-${overhang}Z`} fill="url(#timber-edge)" />
        <path d="M0 0H200" stroke="#ffedc8" strokeWidth=".8" />
        <path d="M1 3Q44 2 96 3T199 3 M1 7Q55 8 103 7T199 7"
          stroke="#703818" opacity=".39" strokeWidth=".55" />
        <g transform={`translate(${knot} 5)`}>
          <path d="M-23 0Q-6 0 -3 1.4T13 0" stroke="#ffe0a6" strokeWidth=".55" opacity=".7"/>
          <ellipse rx="2.1" ry=".96" fill="#723516" opacity=".62"/>
        </g>
        <rect width="200" height="11" fill="url(#timber-light)" />
        <path d="M0 9.5H200" stroke="#512408" strokeWidth="1.5" opacity=".34" />
      </g>
      <path d={`M${x} ${y}v${depth}l-${width} .5v-${depth}Z`}
        fill="#cd8246" stroke="#85421d" strokeWidth=".5"/>
      <path d={`M${x-width} ${y+.5}l${width} -.5v${depth}`}
        stroke="#ffe1a3" strokeWidth=".8"/>
    </g>
  );
}

export default function RiverFrame() {
  return (
    <svg className="river-timber" viewBox="0 0 1672 941" fill="none"
      aria-hidden="true" strokeLinejoin="round">
      <defs>
        <linearGradient id="timber-side" x2="0" y2="1">
          <stop stopColor="#eaad73" />
          <stop offset=".34" stopColor="#d38c50" />
          <stop offset=".85" stopColor="#ac5a27" />
          <stop offset="1" stopColor="#78401e" />
        </linearGradient>
        <linearGradient id="timber-edge">
          <stop stopColor="#ffc376" />
          <stop offset=".33" stopColor="#ffdcaa" />
          <stop offset=".74" stopColor="#ffd79f" />
          <stop offset="1" stopColor="#edaa64" />
        </linearGradient>
        <linearGradient id="timber-light">
          <stop stopColor="#683310" stopOpacity=".33"/>
          <stop offset=".32" stopColor="#fcb46e" stopOpacity=".12"/>
          <stop offset=".8" stopColor="#ec954c" stopOpacity=".03"/>
          <stop offset="1" stopColor="#7b3512" stopOpacity=".39"/>
        </linearGradient>
        <linearGradient id="timber-bays" gradientUnits="userSpaceOnUse"
          x1="1020" y1="431" x2="1047" y2="361">
          <stop stopColor="#522811"/>
          <stop offset=".23" stopColor="#783815"/>
          <stop offset=".78" stopColor="#985328"/>
          <stop offset="1" stopColor="#54240e"/>
        </linearGradient>
        <linearGradient id="timber-fascia" x2="0" y2="1">
          <stop stopColor="#e9a365" />
          <stop offset=".19" stopColor="#ffcd90" />
          <stop offset=".67" stopColor="#eea663" />
          <stop offset="1" stopColor="#bf7138" />
        </linearGradient>
        <g id="timber-bolt">
          <circle r="1.35" fill="#723b1a" />
          <circle cy="-.28" r=".92" fill="#a89883" />
          <circle cy="-.58" r=".47" fill="#f3e7d4" />
        </g>
      </defs>
      {/* Recessed bays, ridge, and the low canopy at the back. */}
      <path fill="url(#timber-bays)" d="M638 472L738 449 878 393 1303 318 1063 442 639 483Z" />
      <path d="M640 472L738 449 878 393 1303 318" stroke="#ffce91" strokeWidth="2"/>
      <path d="M879 394L1303 319V327L879 401Z" fill="url(#timber-side)" />
      <path d="M639 472L738 449 878 393 740 465 639 476Z" fill="url(#timber-side)" />
      <path d="M639 472L738 449 878 393" stroke="url(#timber-edge)" strokeWidth="1.7" />
      {/* Short return timbers are clipped to the sloping back edge.
          They have the same section and seats as the full-length ones. */}
      <Rafter index={0} run={[659, 470.5, 671, 464.4]} />
      <Rafter index={0} run={[679, 468.5, 701, 457.5]} />
      <Rafter index={0} run={[699, 466.7, 731, 450.6]} />
      <Rafter index={0} run={[719, 464.9, 792, 427.4]} />
      {Array.from({ length: bays + 1 }, (_, index) => <Rafter key={index} index={index} />)}
      {/* Continuous eaves beam and front bargeboard cover the birdsmouths. */}
      <path d="M640 476L1063 438V453L640 486Z" fill="url(#timber-fascia)" stroke="#874519" strokeWidth=".8" />
      <path d="M640 476L1063 438M1063 433L1303 318 1494 438" stroke="#ffdbaa" strokeWidth="1.6"/>
      <path d="M642 481L1062 444M641 484L1062 450" stroke="#a8541b" strokeWidth=".6" opacity=".52"/>
      <path d="M1063 433L1303 318 1494 438V446L1303 328 1063 445Z" fill="url(#timber-side)" stroke="#8f4a1f" strokeWidth=".6"/>
      <path d="M1063 433L1303 318 1494 438" stroke="url(#timber-edge)" strokeWidth="2"/>
      <path d="M1064 442L1303 326 1493 444" stroke="#8a481c" strokeWidth=".8"/>
      <path d="M1064 437L1303 322 1493 441" stroke="#fddaa5" strokeWidth=".7" opacity=".48"/>
      <path d="M1064 443L1091 431 1091 440 1064 453Z" fill="#995025" />
      <use href="#timber-bolt" x="1069" y="445" />
      <use href="#timber-bolt" x="1083" y="438" />
      {[653, 702, 765, 813, 846, 969, 1058].map(x => (
        <g key={x} transform={`translate(${x} ${479-(x-640)*.089})`}>
          <use href="#timber-bolt"/>
          <use href="#timber-bolt" y="5"/>
        </g>
      ))}
    </svg>
  );
}
