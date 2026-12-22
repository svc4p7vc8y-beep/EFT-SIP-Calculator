import { roofRun } from "./river-roof.js";

// Coordinates refer to the unscaled 1672 × 941 photograph, including the lens.
const detail = [
  ["M648 467L1092 419 1302 316 1492 435 M1092 419L782 450 920 395 1302 316", 0, 2],
  ["M648 467V478L1093 434 1302 337 1489 449V434 M1093 434V419", .012, 1.6],
  ["M653 478V571L1488 568V449 M648 572V580L1488 576V568", .018, 1.5],
  ["M1093 434V569M1100 431V569M1121 421V569M1434 418V568M1467 438V568", .035, 1.6],
  ["M1121 425L1274 350 1434 442V568H1121Z M1121 443L1434 453", .046, 2],
  ["M1121 449L1434 458M1188 393V568M1247 363V568M1338 386V568M1426 438V568", .064, 2.4],
  ["M1489 440L1573 463V471L1489 466M1567 471V557L1489 568M1496 550V483H1526V546Z", .067, 1.4],
  ["M855 458V570M864 457V570M1016 442V569M865 474L1016 460M939 467V569M899 471V569", .078, 1.7],
  ["M1179 341V305H1197V337M1176 305V301H1200V305ZM1179 315H1197", .088, 1.6],
  ["M1285 401V461M1263 478Q1263 461 1285 461T1307 478Q1285 485 1263 478Z", .105, 1.2],
  ["M714 569V542L735 544V557H746V569M782 568V552H856V568M790 552L794 538H851V552M815 538V552M782 561H856", .115, 1.1],
  ["M1194 565V549H1238V565M1257 565V548H1314V565M1261 548V536H1309V548M1354 563V485H1392V563M1361 546V513H1385V546Z", .13, 1.2],
];
for (const x of [657,701,770,812,855,968]) {
  const y = 478 - (x-648)*.099;
  detail.push([`M${x} ${y}V570h4V${y}`, .03+(x-650)/5000, 1.1]);
}
for (const [a,b] of [[1023,1090],[1106,1121],[1440,1467],[1472,1488]]) {
  for (let x=a; x<b; x+=6) {
    const y=x<1092?434+(1092-x)*.099:x<1121?434-(x-1092)*.46:449-(1489-x)*.6;
    detail.push([`M${x} ${y}V568`, .14+(x-a)/1500, .7]);
  }
}

function Roof({ compact }) {
  const bays = compact ? 8 : 14;
  const ribs = compact ? 10 : 20;
  return (
    <g className={compact ? "roof-small" : "roof-large"}>
      <g className="roof-frame">
        {Array.from({ length:bays }, (_,i) => {
          const [x,y,a,b] = roofRun((i+.5)/bays);
          const breadth=compact?8:5;
          return <g key={i} style={{ "--place": .063 + i / bays * .15 }}>
            <path fill="#d1a878" d={`M${x} ${y}L${a} ${b}v7L${x} ${y+7}Z`} />
            <path fill="#f3dfb9" d={`M${x} ${y}L${a} ${b}h${breadth}L${x+breadth} ${y}Z`} />
            <path fill="#b58756" d={`M${x} ${y}h${breadth}v7h-${breadth}Z`} />
          </g>;
        })}
        <path fill="#e1c096" d="M1092 420L1302 316 1492 435V445L1302 328 1092 431Z"/>
        <path fill="#d5aa73" d="M782 457L1092 426V433L782 464Z"/>
      </g>
      <g className="roof-skin">
        <path fill="url(#river-metal)" d="M782 450L920 395 1302 316 1092 419Z"/>
        {Array.from({length:ribs-1}, (_,i)=>{
          const [x,y,a,b] = roofRun((i+1)/ribs);
          const d = `M${x} ${y}L${a} ${b}`;
          return <g key={i}>
            <path d={d} stroke="#475358" strokeWidth={compact?2:1.55}/>
            <path d={d} stroke="#fffaf0" strokeWidth={compact?1.35:1} transform="translate(0 1.45)"/>
          </g>;
        })}
        <path d="M782 450L1092 419 1302 316M920 395L1302 316" strokeWidth="2.4"/>
      </g>
      <g className="roof-wing">
        <path d="M1302 316L1492 435" strokeWidth="2.4"/>
        <path d="M1490 440L1573 463 1490 459ZM1490 446L1550 462M1490 452L1526 461"/>
      </g>
    </g>
  );
}

export default function RiverDrawing() {
  return (
    <svg viewBox="0 0 1672 941" className="river-drawing" fill="none"
      stroke="#493f33" strokeWidth="1" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <defs>
        <linearGradient id="river-metal" x2=".28" y2="1">
          <stop stopColor="#829197"/>
          <stop offset=".52" stopColor="#e0e1d9"/>
          <stop offset="1" stopColor="#98a5a6"/>
        </linearGradient>
      </defs>
      {detail.map(([d,start,width]) => (
        <path key={d} d={d} pathLength="1" strokeWidth={width} style={{ "--start":start }} />
      ))}
      <Roof compact={false} />
      <Roof compact />
    </svg>
  );
}
