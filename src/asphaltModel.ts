export type AsphaltSegmentType = "constant" | "transition";
export type AsphaltTransitionSide = "both" | "left" | "right";
export type AsphaltAlignment = "auto" | "axis" | "top" | "bottom";

export type AsphaltSegmentGeometryInput = {
  id: string;
  fromCentiPk: number;
  toCentiPk: number;
  widthM: number;
  endWidthM: number;
  thicknessCm: number;
  segmentType: AsphaltSegmentType;
  transitionSide: AsphaltTransitionSide;
  alignment: AsphaltAlignment;
  volumeM3: number;
};

export type AsphaltSegmentGeometry = AsphaltSegmentGeometryInput & {
  resolvedAlignment: Exclude<AsphaltAlignment, "auto">;
  topStartM: number;
  bottomStartM: number;
  topEndM: number;
  bottomEndM: number;
};

const isTouching = (previous: AsphaltSegmentGeometry, next: AsphaltSegmentGeometryInput) =>
  Math.abs(previous.toCentiPk - next.fromCentiPk) < 1e-7;

function resolveAlignment(
  segment: AsphaltSegmentGeometryInput,
  previous: AsphaltSegmentGeometry | null,
): Exclude<AsphaltAlignment, "auto"> {
  if (segment.alignment !== "auto") return segment.alignment;
  if (!previous || !isTouching(previous, segment)) return "axis";
  if (previous.segmentType === "transition" && previous.transitionSide === "left") return "bottom";
  if (previous.segmentType === "transition" && previous.transitionSide === "right") return "top";
  if (previous.resolvedAlignment === "top" || previous.resolvedAlignment === "bottom") return previous.resolvedAlignment;
  return "axis";
}

/** Resolve segment edges in road coordinates. Positive Y is the upper/left edge. */
export function calculateAsphaltGeometry(segments: readonly AsphaltSegmentGeometryInput[]): AsphaltSegmentGeometry[] {
  let previous: AsphaltSegmentGeometry | null = null;
  return [...segments]
    .sort((a, b) => a.fromCentiPk - b.fromCentiPk || a.toCentiPk - b.toCentiPk)
    .map((segment) => {
      const resolvedAlignment = resolveAlignment(segment, previous);
      let topStartM: number;
      let bottomStartM: number;
      if (previous && isTouching(previous, segment) && resolvedAlignment === "top") {
        topStartM = previous.topEndM;
        bottomStartM = topStartM - segment.widthM;
      } else if (previous && isTouching(previous, segment) && resolvedAlignment === "bottom") {
        bottomStartM = previous.bottomEndM;
        topStartM = bottomStartM + segment.widthM;
      } else {
        topStartM = segment.widthM / 2;
        bottomStartM = -segment.widthM / 2;
      }

      let topEndM = topStartM;
      let bottomEndM = bottomStartM;
      if (segment.segmentType === "transition") {
        if (segment.transitionSide === "left") topEndM = bottomStartM + segment.endWidthM;
        else if (segment.transitionSide === "right") bottomEndM = topStartM - segment.endWidthM;
        else {
          const center = (topStartM + bottomStartM) / 2;
          topEndM = center + segment.endWidthM / 2;
          bottomEndM = center - segment.endWidthM / 2;
        }
      }

      const item: AsphaltSegmentGeometry = {
        ...segment,
        resolvedAlignment,
        topStartM,
        bottomStartM,
        topEndM,
        bottomEndM,
      };
      previous = item;
      return item;
    });
}

export function asphaltSegmentAreaM2(segment: Pick<AsphaltSegmentGeometryInput, "fromCentiPk" | "toCentiPk" | "widthM" | "endWidthM">) {
  const lengthM = segment.toCentiPk - segment.fromCentiPk;
  return lengthM * (segment.widthM + segment.endWidthM) / 2;
}

export function asphaltSegmentWidthLabel(segment: Pick<AsphaltSegmentGeometryInput, "widthM" | "endWidthM" | "segmentType">, digits = 2) {
  const format = (value: number) => value.toLocaleString("ru-RU", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return segment.segmentType === "transition" ? `${format(segment.widthM)} → ${format(segment.endWidthM)} м` : `${format(segment.widthM)} м`;
}

export function asphaltTransitionSideLabel(side: AsphaltTransitionSide) {
  return side === "left" ? "левая сторона" : side === "right" ? "правая сторона" : "обе стороны";
}
