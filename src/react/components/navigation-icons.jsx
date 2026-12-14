import React from 'react';
import { Truck } from 'lucide-react';

const Icon = ({ children, size = 24, strokeWidth = 2, ...props }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{children}</svg>
);

export const PlanIcon = props => <Icon {...props}><path d="M3 3h18v18H3zM3 11h8V3M11 11v10M11 15h10M16 15v6"/><path d="M7 11v2m4 5h2"/></Icon>;
export const FurnitureIcon = props => <Icon {...props}><path d="M2 13h11v5H2zM3 13V8h9v5M4 18v2m8-2v2M13 9v4"/><path d="M17 9a3 3 0 1 1 4 2.8V14h-4v-2.2A3 3 0 0 1 17 9ZM17 16h4m-3 2h2"/></Icon>;
// Use the same rounded strokes and open silhouettes as the Lucide section icons.
export const ScrewPileIcon = props => <Icon {...props}>
  <path d="M7 2h10v3H7zM10.5 5v14l1.5 3 1.5-3V5M6.5 14l11-3m-10 6 9-2.5m-8 5.5 7-2"/>
</Icon>;

// Long OSB facing, recessed insulation and projecting skin on the cut side.
const Panel = () => <g strokeWidth="1.85">
  <path d="M5 3.5 18 7v23L5 26.5Z"/>
  <path d="m5 3.5 6-2L24 5v22l-6 3M18 7l6-2"/>
  <path d="M21.5 9.3v15.5l-3 1.5" strokeWidth="1.4"/>
  <path d="m8 10 2-1.2m3 6 2 1m-7 3 1.5 1.2m2.5 3.3 2-1.1" strokeWidth="1.35"/>
</g>;
export const SipPanelIcon = props => <Icon {...props} viewBox="0 0 32 32">
  <g transform="translate(1.5 0)"><Panel /></g>
</Icon>;
export const PanelOrderIcon = props => <Icon {...props} viewBox="0 0 32 32">
  <g transform="translate(-3 1) scale(.94)"><Panel /></g>
  <path d="M22 4.5 26 6v21l-4 2M27 5.5 30 7v19l-1.4 1" strokeWidth="1.7"/>
</Icon>;

export const ScrewIcon = props => <Icon {...props}>
  <g transform="rotate(-43 12 12)" strokeWidth="1.7">
    <path d="M6 1.8h12V4l-4.2 4v10.5L12 22l-1.8-3.5V8L6 4ZM6 4h12M12 2v2m-3.5 7 7-2m-7 5.6 7-2m-7 5.6 7-2"/>
  </g>
</Icon>;
export const SawIcon = props => <Icon {...props}>
  <path d="M2 17 15 4l5 5-2 2-1.6-.4.1 1.8-2-.2.2 2-2-.2.2 2-2-.2.2 2-2-.2.2 2-2-.2.1 1.5L2 20Z" strokeWidth="1.5"/>
  <path d="m14 5 2-2a2 2 0 0 1 3 0l3 3a2 2 0 0 1 0 3l-2 1.5M18 5.5l2 2" strokeWidth="1.8"/>
</Icon>;
export const RoofIcon = props => <Icon {...props}>
  <path d="M2 15 9.5 6H17l5 9H14.5l-5-9M3 18h18m-14.5-3 3-4 2 4"/>
</Icon>;
export const TerraceIcon = props => <Icon {...props}>
  <path d="m1.5 9 6-6 6 6M3 8v12h18M12 8v12M6.5 12h2v4h-2zM12 9l10 3m-2 0v8m-8-5h8m-4 0v5"/>
</Icon>;
export const WindowIcon = props => <Icon {...props}>
  <path d="M3 21V3h9v18m0-15h9v11h-9M2 21h12M8 12h.1M16 6v11"/>
</Icon>;
export const PlugIcon = props => <Icon {...props}>
  <path d="M8 2v6m8-6v6M4 8h16M5.5 8v3a6.5 6.5 0 0 0 13 0V8M12 17.5V19q0 3 4 3h2"/>
</Icon>;
export const FacadeIcon = props => <Icon {...props}>
  <path d="m2 11 7-7 3 3M4 9v12h13v-6M8 21v-7h4v7M17 2q.8 5.2 5.5 6-4.7.8-5.5 6-.8-5.2-5.5-6Q16.2 7.2 17 2ZM21 16v4m-2-2h4" strokeWidth="1.75"/>
</Icon>;

export const sectionIcons = {
  plan:PlanIcon, sip:SipPanelIcon, piles:ScrewPileIcon, roof:RoofIcon,
  terrace:TerraceIcon, openings:WindowIcon, engineering:PlugIcon, delivery:Truck,
};
