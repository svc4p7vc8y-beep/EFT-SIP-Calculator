// Price samples per set, without installation. All dimensions in mm.
// DoorHan publishes base gate prices. Roller pairs are [manual, electric].
export const gateSamples = {
  sectional: {
    source: 'DoorHan RSD02 · сэндвич-панели 40 мм',
    widths: [2500,3000,4000],
    heights: [2250,2500,2750],
    prices: [
      [105923,128421,160261],
      [114625,136488,197833],
      [118020,137975,210780],
    ],
    cities: [
      ['moscow','shchelkovo','syzran'],
      ['moscow','moscow','zheleznodorozhniy'],
      ['zheleznodorozhniy','stavropol','pskov'],
    ],
  },
  roller: {
    source: 'Фортис · PD77',
    url: 'https://rolmarket78.ru/product-category/vorota/rolletnye-vorota',
    widths: [2200,2400,2600,2800,3000,3200,3400],
    heights: [2000,2200,2400,2600],
    prices: [
      [[64500,67404],[69500,71582],[74300,76035],[77800,80214],[83300,84666],[87700,88845],[92400,93298]],
      [[68500,71652],[73200,76104],[77200,80899],[82700,85420],[87500,90146],[92200,94668],[97600,99463]],
      [[73900,75829],[78300,80693],[83500,85763],[88700,90626],[94200,95695],[98500,100490],[103700,106518]],
      [[76000,78912],[81200,83913],[86200,89256],[91500,95216],[97000,100558],[102300,105559],[107500,107500]],
    ],
  },
  wide: {
    source: 'Алюминиевые роллетные ворота с электроприводом',
    url: 'https://rolstavni-rollety.ru/rolletnye-vorota',
    widths: [4000,5000],
    heights: [2000,2500,3000],
    prices: [
      [[null,143100],[null,221800]],
      [[null,167000],[null,245400]],
      [[null,198000],[null,282200]],
    ],
  },
};

export const gateSizes=[[2500,2200],[2500,2500],[3000,2250],[3000,2500],[4000,2500]];
export const newGate=()=>({
  garageDoorType:'sectional-warm',garageDrive:'manual',
  width:gateSizes[0][0]/1000,height:gateSizes[0][1]/1000,garageBase:[...gateSizes[0]],
});

export const gateTitle = o => o.garageDoorType === 'roller-shutter'
  ? 'Роллетные ворота' : 'Секционные тёплые ворота';
export const driveTitle = drive => drive === 'electric' ? 'С электроприводом' : 'Ручной подъём';
export const hasGateDrive = o => ['manual','electric'].includes(o.garageDrive);
export const gateCatalogId = o => hasGateDrive(o)
  ? o.garageDoorType === 'roller-shutter'
    ? o.garageDrive === 'electric' ? 'MAT-GATE-ROLL-AUTO' : 'MAT-GATE-ROLL-HAND'
    : 'MAT-GATE-RSD02'
  : o.garageDoorType === 'roller-shutter' ? 'MAT-243' : 'MAT-242';

export const rsdUrl=(w,h,city)=>`https://${city}.doorhan.ru/catalog/garazhnye-vorota/garazhnye-sekcionnye-vorota-rsd02/cektsionnye-vorota-${w}kh${h}-mm-belye-doorhan-rsd02/`;
export const kitUrl='https://doorhan-moscow.com/catalog/person/drive_set_sectional_1000pro_kit/';
export const kitId='MAT-GATE-SE1000-KIT';
const catalogRow=(id,name,price,priceNote)=>({id,name,kind:'material',cat:'Окна и двери',unit:'компл',price,priceEstimated:true,priceNote});

// Editable reference prices scale the size curves. A drive kit is a fixed cost.
export const GATE_MATERIALS = [
  catalogRow('MAT-GATE-RSD02','Тёплые секционные ворота DoorHan RSD02 · 4000×2500 мм',gateSamples.sectional.prices[1][2],
    'Базовый размер без привода и монтажа. Другие размеры по соотношению цен DoorHan. '+rsdUrl(4000,2500,'zheleznodorozhniy')),
  catalogRow(kitId,'DoorHan SECTIONAL-1000PRO KIT · привод, направляющая и пульт',33147,
    'За один комплект автоматики. Для коммерческого предложения уточнить массу полотна и длину рейки. '+kitUrl),
  ...['manual','electric'].map((garageDrive,n)=>{
    const sample=gateSamples.roller;
    const price=Math.round((sample.prices[2][4][n]+sample.prices[3][4][n])/2);
    return catalogRow(gateCatalogId({garageDoorType:'roller-shutter',garageDrive}),
      `Роллетные ворота · ${driveTitle(garageDrive)} · 3000×2500 мм`,price,
      'Базовая цена без монтажа по размерам 3000×2400 и 3000×2600. Изменение цены масштабирует весь ряд. '+sample.url+
        (n?' · Широкие ворота '+gateSamples.wide.url:''));
  }),
];

export function withGatePrices(rows) {
  const absent=GATE_MATERIALS.filter(g=>!rows.some(r=>r.id===g.id));
  return absent.length ? [...rows,...absent.map(r=>({...r}))] : rows;
}
