import type {
  IChartApi,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  Time,
  UTCTimestamp,
} from "lightweight-charts";
import { FVG_COLORS, type FairValueGapZone } from "./fair-value-gaps";

export { FVG_COLORS };

type ProjectedRect = {
  zone: FairValueGapZone;
  left: number;
  right: number;
  width: number;
  top: number;
  bottom: number;
  height: number;
  ceY: number;
};

/**
 * Read-only FVG overlay attached to the candlestick series:
 * - Draws mitigated zones with softer opacity truncated at the first full-fill candle.
 * - Draws active unmitigated zones extending to the right chart edge with a clear CE dashed midline.
 * - Uses left-aligned compact tags so right-edge Support/Resistance and Liquidity labels never collide.
 */
export class FairValueGapsPrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null;
  private series: SeriesAttachedParameter<Time>["series"] | null = null;
  private requestUpdate: (() => void) | null = null;
  private zones: FairValueGapZone[];
  private readonly views: IPrimitivePaneView[];

  constructor(zones: FairValueGapZone[] = []) {
    this.zones = zones;

    const projectZones = (mediaSize: { width: number; height: number }): ProjectedRect[] => {
      if (!this.chart || !this.series || !this.zones.length) return [];
      const timeScale = this.chart.timeScale();
      const visibleRange = timeScale.getVisibleRange();
      const visibleFrom =
        visibleRange && typeof visibleRange.from === "number" ? visibleRange.from : null;
      const visibleTo =
        visibleRange && typeof visibleRange.to === "number" ? visibleRange.to : null;

      // Render mitigated zones beneath active unmitigated zones.
      const ordered = [
        ...this.zones.filter((zone) => zone.mitigated),
        ...this.zones.filter((zone) => !zone.mitigated),
      ];

      const rects: ProjectedRect[] = [];
      for (const zone of ordered) {
        const upperY = this.series.priceToCoordinate(zone.upper);
        const lowerY = this.series.priceToCoordinate(zone.lower);
        const ceY = this.series.priceToCoordinate(zone.ce);
        if (upperY == null || lowerY == null || ceY == null) continue;

        const top = Math.min(upperY, lowerY);
        const bottom = Math.max(upperY, lowerY);
        if (bottom < 0 || top > mediaSize.height) continue;

        const startX = timeScale.timeToCoordinate(zone.startTime as UTCTimestamp);
        let rawLeft: number;
        if (startX == null) {
          if (visibleFrom != null && zone.startTime <= visibleFrom) rawLeft = 0;
          else continue;
        } else {
          rawLeft = startX;
        }

        let rawRight: number;
        if (zone.mitigated && zone.mitigatedTime != null) {
          const endX = timeScale.timeToCoordinate(zone.mitigatedTime as UTCTimestamp);
          if (endX == null) {
            if (visibleTo != null && zone.mitigatedTime >= visibleTo) rawRight = mediaSize.width;
            else continue;
          } else {
            rawRight = endX;
          }
        } else {
          rawRight = mediaSize.width;
        }

        const left = Math.max(0, rawLeft);
        const right = Math.min(mediaSize.width, rawRight);
        const width = right - left;
        if (width <= 0) continue;

        rects.push({
          zone,
          left,
          right,
          width,
          top,
          bottom,
          height: Math.max(1, bottom - top),
          ceY,
        });
      }
      return rects;
    };

    const boxesRenderer: IPrimitivePaneRenderer = {
      draw: (target) =>
        target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
          const rects = projectZones(mediaSize);
          if (!rects.length) return;

          for (const rect of rects) {
            const { zone, left, right, width, top, height, ceY } = rect;
            const color = FVG_COLORS[zone.direction];

            ctx.save();
            // Translucent zone body
            ctx.fillStyle = color;
            ctx.globalAlpha = zone.mitigated ? 0.06 : 0.14;
            ctx.fillRect(left, top, width, height);

            // Crisp zone boundary
            ctx.strokeStyle = color;
            ctx.globalAlpha = zone.mitigated ? 0.28 : 0.55;
            ctx.lineWidth = 1;
            ctx.setLineDash([]);
            if (width >= 2 && height >= 2) {
              ctx.strokeRect(
                Math.round(left) + 0.5,
                Math.round(top) + 0.5,
                Math.max(1, Math.round(width) - 1),
                Math.max(1, Math.round(height) - 1)
              );
            }

            // CE (Consequent Encroachment / 50% midpoint) dashed line
            if (ceY >= 0 && ceY <= mediaSize.height) {
              const lineY = Math.round(ceY) + 0.5;
              ctx.beginPath();
              ctx.strokeStyle = color;
              ctx.globalAlpha = zone.mitigated ? 0.5 : 0.9;
              ctx.lineWidth = 1;
              ctx.setLineDash(zone.mitigated ? [3, 3] : [5, 4]);
              ctx.moveTo(left, lineY);
              ctx.lineTo(right, lineY);
              ctx.stroke();
            }

            ctx.restore();
          }
        }),
    };

    const labelsRenderer: IPrimitivePaneRenderer = {
      draw: (target) =>
        target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
          const rects = projectZones(mediaSize).filter((rect) => !rect.zone.mitigated);
          if (!rects.length) return;

          ctx.save();
          ctx.font = "600 10px sans-serif";
          ctx.textAlign = "left";

          for (const rect of rects) {
            const { zone, left, width, top, height, ceY } = rect;
            if (width < 40 || height < 14) continue;
            const color = FVG_COLORS[zone.direction];

            const tag = zone.direction === "bullish" ? "FVG ↑" : "FVG ↓";
            const tagWidth = ctx.measureText(tag).width;
            const tagX = Math.min(left + 4, mediaSize.width - tagWidth - 8);
            const tagY = Math.max(2, Math.min(mediaSize.height - 14, top + 2));

            ctx.globalAlpha = 0.85;
            ctx.fillStyle = "rgba(17, 24, 39, 0.78)";
            ctx.fillRect(tagX - 2, tagY, tagWidth + 4, 12);
            ctx.globalAlpha = 0.95;
            ctx.fillStyle = color;
            ctx.textBaseline = "top";
            ctx.fillText(tag, tagX, tagY + 1);

            // Show subtle "CE" marker alongside the dashed midline when tall enough not to overlap.
            if (width >= 56 && height >= 30 && ceY - top >= 15 && ceY <= mediaSize.height - 4) {
              const ceLabel = "CE";
              const ceWidth = ctx.measureText(ceLabel).width;
              const ceX = Math.min(left + 4, mediaSize.width - ceWidth - 8);
              ctx.globalAlpha = 0.78;
              ctx.fillStyle = "rgba(17, 24, 39, 0.75)";
              ctx.fillRect(ceX - 2, ceY - 11, ceWidth + 4, 11);
              ctx.globalAlpha = 0.9;
              ctx.fillStyle = color;
              ctx.textBaseline = "bottom";
              ctx.fillText(ceLabel, ceX, ceY - 1);
            }
          }

          ctx.restore();
        }),
    };

    this.views = [
      { zOrder: () => "bottom", renderer: () => boxesRenderer },
      { zOrder: () => "top", renderer: () => labelsRenderer },
    ];
  }

  attached({ chart, series, requestUpdate }: SeriesAttachedParameter<Time>) {
    this.chart = chart;
    this.series = series;
    this.requestUpdate = requestUpdate;
    requestUpdate();
  }

  detached() {
    const repaint = this.requestUpdate;
    this.chart = null;
    this.series = null;
    this.requestUpdate = null;
    repaint?.();
  }

  paneViews() {
    return this.views;
  }

  setZones(zones: FairValueGapZone[]) {
    this.zones = zones;
    this.requestUpdate?.();
  }
}
