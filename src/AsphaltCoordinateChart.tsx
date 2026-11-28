import { useMemo, useState } from "react";
import {
  asphaltSegmentWidthLabel,
  asphaltTransitionSideLabel,
  calculateAsphaltGeometry,
  type AsphaltSegmentGeometryInput,
} from "./asphaltModel";

type Props = {
  routeStart: number;
  routeEnd: number;
  segments: readonly AsphaltSegmentGeometryInput[];
};

const formatPk = (centiPk: number) => (centiPk / 100).toLocaleString("ru-RU", { minimumFractionDigits: centiPk % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 });
const formatAxis = (value: number) => value.toLocaleString("ru-RU", { maximumFractionDigits: 0 });

export function AsphaltCoordinateChart({ routeStart, routeEnd, segments }: Props) {
  const [focusedSegment, setFocusedSegment] = useState<string | null>(null);
  const geometries = useMemo(() => calculateAsphaltGeometry(segments), [segments]);
  const width = 1200;
  const height = 330;
  const left = 58;
  const right = 20;
  const top = 20;
  const bottom = 43;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const routeLength = Math.max(1, routeEnd - routeStart);
  const maxEdge = Math.max(5, ...geometries.flatMap((segment) => [
    Math.abs(segment.topStartM), Math.abs(segment.bottomStartM), Math.abs(segment.topEndM), Math.abs(segment.bottomEndM),
  ]));
  const yMax = Math.ceil(maxEdge / 2) * 2;
  const yStep = yMax > 10 ? 4 : 2;
  const x = (station: number) => left + ((station - routeStart) / routeLength) * plotWidth;
  const y = (offset: number) => top + ((yMax - offset) / (2 * yMax)) * plotHeight;
  const lastGeometry = geometries[geometries.length - 1];
  const uncoveredTop = lastGeometry?.topEndM ?? 4;
  const uncoveredBottom = lastGeometry?.bottomEndM ?? -4;
  const routePkLength = routeLength / 100;
  const labelEvery = routePkLength > 130 ? 10 : routePkLength > 50 ? 5 : 1;

  const uncovered: Array<{ from: number; to: number }> = [];
  let cursor = routeStart;
  for (const segment of geometries) {
    if (segment.fromCentiPk > cursor) uncovered.push({ from: cursor, to: segment.fromCentiPk });
    cursor = Math.max(cursor, segment.toCentiPk);
  }
  if (cursor < routeEnd) uncovered.push({ from: cursor, to: routeEnd });

  const tooltipText = (segment: AsphaltSegmentGeometryInput) => {
    const widthText = asphaltSegmentWidthLabel(segment, 1);
    const sideText = segment.segmentType === "transition" && segment.transitionSide !== "both"
      ? ` · ${asphaltTransitionSideLabel(segment.transitionSide)}` : "";
    return `ПК ${formatPk(segment.fromCentiPk)} → ПК ${formatPk(segment.toCentiPk)} · ${widthText}${sideText} · толщина ${segment.thicknessCm.toLocaleString("ru-RU", { maximumFractionDigits: 2 })} см`;
  };

  return <section className="asphalt-chart-panel" aria-label="Координатная схема дороги">
    <div className="asphalt-chart-heading">
      <strong>Ширина покрытия относительно оси дороги, м</strong>
      <span>X — пикетаж · Y — расстояние от оси</span>
    </div>
    <div className="asphalt-chart-wrap">
      <svg className="asphalt-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby="asphalt-chart-title asphalt-chart-desc" preserveAspectRatio="none">
        <title id="asphalt-chart-title">Координатная схема уложенного асфальта</title>
        <desc id="asphalt-chart-desc">Положительное направление вверх соответствует левой стороне дороги, вниз — правой. Шаг пикетажа равен ста метрам.</desc>
        <defs>
          <pattern id="asphalt-uncovered-hatch" patternUnits="userSpaceOnUse" width="20" height="20">
            <rect width="20" height="20" className="asphalt-hatch-base" />
            <path d="M-10 10L10 -10M0 20L20 0M10 30L30 10" className="asphalt-hatch-line" />
          </pattern>
          <linearGradient id="asphalt-segment-fill" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" className="asphalt-fill-start" />
            <stop offset="1" className="asphalt-fill-end" />
          </linearGradient>
        </defs>
        <rect className="asphalt-chart-plot" x={left} y={top} width={plotWidth} height={plotHeight} />
        {Array.from({ length: Math.ceil(routeLength / 100) + 1 }, (_, index) => {
          const station = Math.min(routeEnd, routeStart + index * 100);
          const isEnd = station === routeEnd;
          return <g key={`x-${station}`}>
            <line className="asphalt-chart-grid" x1={x(station)} y1={top} x2={x(station)} y2={top + plotHeight} />
            {(index % labelEvery === 0 || isEnd) && <text className="asphalt-chart-tick" x={x(station)} y={height - 18} textAnchor="middle">{formatPk(station)}</text>}
          </g>;
        })}
        {Array.from({ length: Math.floor((2 * yMax) / yStep) + 1 }, (_, index) => {
          const offset = -yMax + index * yStep;
          return <g key={`y-${offset}`}>
            <line className={`asphalt-chart-grid${offset === 0 ? " zero" : ""}`} x1={left} y1={y(offset)} x2={left + plotWidth} y2={y(offset)} />
            <text className="asphalt-chart-tick" x={left - 9} y={y(offset) + 4} textAnchor="end">{formatAxis(Math.abs(offset))}</text>
          </g>;
        })}
        {uncovered.map((gap) => <rect key={`gap-${gap.from}`} className="asphalt-chart-uncovered" x={x(gap.from)} y={y(uncoveredTop)} width={Math.max(0, x(gap.to) - x(gap.from))} height={y(uncoveredBottom) - y(uncoveredTop)} />)}
        {geometries.map((segment, index) => {
          const points = [
            [x(segment.fromCentiPk), y(segment.topStartM)],
            [x(segment.toCentiPk), y(segment.topEndM)],
            [x(segment.toCentiPk), y(segment.bottomEndM)],
            [x(segment.fromCentiPk), y(segment.bottomStartM)],
          ].map(([pointX, pointY]) => `${pointX},${pointY}`).join(" ");
          const label = segment.segmentType === "transition"
            ? asphaltSegmentWidthLabel(segment, 1)
            : asphaltSegmentWidthLabel(segment, 1);
          const side = segment.segmentType === "transition" && segment.transitionSide !== "both"
            ? ` · ${asphaltTransitionSideLabel(segment.transitionSide)}` : "";
          const labelText = `${label}${side}`;
          const labelWidth = Math.max(58, labelText.length * 7.1 + 16);
          const segmentWidth = x(segment.toCentiPk) - x(segment.fromCentiPk);
          const centerTop = (y(segment.topStartM) + y(segment.topEndM)) / 2;
          const centerBottom = (y(segment.bottomStartM) + y(segment.bottomEndM)) / 2;
          const centerX = (x(segment.fromCentiPk) + x(segment.toCentiPk)) / 2;
          const centerY = (centerTop + centerBottom) / 2;
          const segmentHeight = Math.min(Math.abs(y(segment.topStartM) - y(segment.bottomStartM)), Math.abs(y(segment.topEndM) - y(segment.bottomEndM)));
          const canLabel = segmentWidth >= labelWidth + 14 && segmentHeight >= 26;
          const description = tooltipText(segment);
          return <g key={segment.id}>
            <title>{description}</title>
            <polygon
              className="asphalt-chart-segment"
              points={points}
              fill="url(#asphalt-segment-fill)"
              tabIndex={0}
              role="button"
              aria-label={`${String(index + 1).padStart(2, "0")}. ${description}`}
              onFocus={() => setFocusedSegment(description)}
              onBlur={() => setFocusedSegment(null)}
              onMouseEnter={() => setFocusedSegment(description)}
              onMouseLeave={() => setFocusedSegment(null)}
              onClick={() => setFocusedSegment((current) => current === description ? null : description)}
            />
            {canLabel && <g className="asphalt-chart-label" aria-hidden="true">
              <rect x={centerX - labelWidth / 2} y={centerY - 10} width={labelWidth} height={20} rx={5} />
              <text x={centerX} y={centerY + 1}>{labelText}</text>
            </g>}
          </g>;
        })}
        <line className="asphalt-chart-axis" x1={left} y1={top} x2={left} y2={top + plotHeight} />
        <line className="asphalt-chart-axis" x1={left} y1={top + plotHeight} x2={left + plotWidth} y2={top + plotHeight} />
        <text className="asphalt-chart-axis-label" x={left + plotWidth} y={height - 2} textAnchor="end">ПК</text>
        <text className="asphalt-chart-axis-label" x="8" y={top + 3}>м</text>
      </svg>
      {focusedSegment && <div className="asphalt-chart-tooltip" role="status">{focusedSegment}</div>}
    </div>
    <div className="asphalt-chart-footer">
      <div className="asphalt-chart-legend"><span><i className="asphalt-legend-fill" />Уложенный асфальт</span><span><i className="asphalt-legend-hatch" />Не уложено</span></div>
      <span>Шкалы: X — ПК {formatPk(routeStart)}–{formatPk(routeEnd)} (1 ПК = 100 м) · Y — 0–{formatAxis(yMax)} м от оси вверх и вниз</span>
    </div>
  </section>;
}
