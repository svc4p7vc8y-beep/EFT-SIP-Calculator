import { useId } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowLeftRight, ArrowUpDown,
  Blocks, Box, Check, Columns2, Columns3, DoorClosed, DoorOpen, Grid2X2, Grid3X3,
  Hand, House, Layers3, Link2, Minus, PanelTop, PanelsTopLeft, RectangleHorizontal,
  Rows3, Snowflake, Sun, Unlink2, Wand2, Warehouse, X,
} from 'lucide-react';
import { ScrewPileIcon, SipPanelIcon, TerraceIcon } from './navigation-icons.jsx';
import { toolIcons } from './ProjectIcons.jsx';
import '../styles/parameter-choices.css';

const profiles = {
  gable: 'M2 15 16 5l14 10M5 13v7h22v-7',
  shed: 'M2 15 30 5M5 14v6h22V6',
  continuation: 'M2 5 16 12 30 19M5 7v14h23v-3M16 12v9',
  hip: 'M2 16 10 6h12l8 10H2Zm8-10 4 10m8-10-4 10M5 16v4h22v-4',
  tiered: 'M2 14 16 4v10l14-6M5 12v8h22V9',
  flat: 'M2 9h28M5 9v11h22V9',
  'flat-parapet': 'M4 6v14h24V6M4 11h24M2 6h4m20 0h4',
  hanging: 'M2 19 16 4l14 15H2Zm7-8h14',
  layered: 'M2 19 16 4l14 15H2Zm14-15v15M9 12v7m14-7v7',
  truss: 'M2 19 16 4l14 15H2Zm7-7 7 7 7-7M16 4v15',
  profile: 'M1 16h3l2-8h3l2 8h5l2-8h3l2 8h8',
  slate: 'M1 15q2-10 5 0t5 0t5 0t5 0t5 0t5 0',
  'profile-st15': 'M1 16h2V9h2v7h10V9h2v7h10V9h2v7h2',
  'metal-tile': 'M2 10q4-8 9 0t10 0 9 0M2 17q4-8 9 0t10 0 9 0',
  soft: 'M2 6h28M2 13h28M2 20h28M6 6v7m10-7v7m10-7v7M11 13v7m10-7v7',
};

const symbols = {
  bindingOnly: toolIcons.bindingLine, screw: ScrewPileIcon, reinforcedConcrete: Columns3, concreteBlock: Blocks, slab: RectangleHorizontal,
  boards: Columns3, timber: Box, nodes: Grid2X2, uniform: Grid3X3, contour: RectangleHorizontal,
  shared: Link2, separate: Unlink2, none: X, auto: Wand2, manual: Hand,
  top: ArrowUp, bottom: ArrowDown, left: ArrowLeft, right: ArrowRight, front: ArrowDown, back: ArrowUp,
  regular: House, attic: PanelTop, 'mineral-wool': Rows3, pps: Grid3X3, 'csp-pps': Layers3,
  frame: Columns3, sip: SipPanelIcon, cold: Snowflake, warm: Sun, combo: Layers3,
  terrace: TerraceIcon, porch: toolIcons.porch, window: PanelsTopLeft,
  garage: Warehouse, entrance: DoorClosed, interior: DoorOpen, panoramic: Columns3,
  'roller-shutter': Rows3, 'sectional-warm': PanelTop, 'thermal-break': Snowflake,
  outer: RectangleHorizontal, wallAxes: Grid2X2, floorEdges: PanelTop,
  floor: ArrowDown, ceiling: ArrowUp, '1.25': Columns2, '0.625': Columns3,
  'bearing-truss': Columns3, purlin: Minus, perimeter: RectangleHorizontal, supports: Columns2,
};

function OptionIcon({ option }) {
  const { value, label } = option;
  if (profiles[value]) {
    return <svg viewBox="0 0 32 24" aria-hidden="true" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={profiles[value]} />
    </svg>;
  }
  if (value === 'x' || value === 'y') {
    // The stored panel axis describes the short edge. The label describes the long edge.
    const horizontal = /вдоль (X|длины)/i.test(label);
    return horizontal ? <ArrowLeftRight /> : <ArrowUpDown />;
  }
  const panelSize = String(value).replace(/^sip/, '');
  if (['124','174','224'].includes(panelSize)) {
    const width = Number(panelSize) / 12;
    return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x={12-width/2} y="4" width={width} height="16" rx="1" />
      <path d={`M${14-width/2} 4v16M${10+width/2} 4v16`} />
    </svg>;
  }
  if (/^\d+x\d+$/.test(value)) {
    const [width, depth] = value.split('x').map(Number);
    const height = Math.min(20, depth / 10);
    const breadth = Math.min(18, width / 7);
    return <svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" strokeWidth="1.5">
      <rect x={12 - breadth / 2} y={12 - height / 2} width={breadth} height={height} fill="#efba66" rx="1" />
    </svg>;
  }
  if (value === 'cold' && label.startsWith('Каркас')) return <Columns3 />;
  if (value === 'sip' && label.startsWith('Тёплая')) return <Sun />;
  const Icon = symbols[value];
  return Icon ? <Icon aria-hidden="true" /> : null;
}

export default function ParameterChoices({ label, options, value, disabled, onChange, hint }) {
  const name = useId();
  const long = options.some(option => option.label.length > 16 || /[^ ]{13}/.test(option.label));
  const columns = long || options.length === 4 ? 2 : Math.min(3, options.length);
  return <div className="field parameter-choice" data-parameter={label} role="radiogroup" aria-label={label}>
    <span>{label}</span>
    <div className={`parameter-options${columns === 2 && options.length % 2 ? " odd-pair" : ""}`} style={{'--option-count': columns}}>
      {options.map(option => {
        const selected = String(value) === String(option.value);
        return <label className="parameter-option" key={option.value}>
          <input type="radio" name={name} value={option.value} checked={selected}
            disabled={disabled || option.disabled} onChange={event => onChange(event.target.value)} />
          <span className="option-content">
            <OptionIcon option={option} />
            <span>{option.label}</span>
            {selected && <Check className="option-check" aria-hidden="true" />}
          </span>
        </label>;
      })}
    </div>
    {hint && <small>{hint}</small>}
  </div>;
}
