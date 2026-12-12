import { useLayoutEffect, useRef } from 'react';
import { library, startPlan } from './library.js';
import { initialise } from './edit.js';
import { catalogPlan } from './drawing.js';
import './drawing.css';

export default function CatalogPlan({ house, compact = false }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const template = library.find((t) => t.project?.id === house.id);
    ref.current.replaceChildren(catalogPlan(initialise(startPlan(template)), compact));
  }, [house.id, compact]);
  return <span ref={ref} className="eft-drawing" />;
}
