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

type TimedBar = { time: number };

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

const HIT_VERTICAL_PADDING_PX = 4;

/**
 * Selectable FVG overlay attached to the candlestick series:
 * - Supports simultaneous display of individually frozen HTF FVGs and live current-timeframe FVGs.
 * - Highlights the currently selected FVG with a crisp border and corner anchors.
 * - Exposes `hitTest(x, y)` (smallest-area-first so inner LTF FVGs are clickable inside larger HTF FVGs).
 */
export class FairValueGapsPrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null;
  private series: SeriesAttachedParameter<Time>["series"] | null = null;
  private requestUpdate: (() => void) | null = null;
  private zones: FairValueGapZone[];
  private windowCandles: readonly TimedBar[] = [];
  private selectedZoneId: string | null = null;
  private lastMediaSize: { width: number; height: number } | null = null;
  private readonly projectZonesFn: (mediaSize: {
    width: number;
    height: number;
  }) => ProjectedRect[];
  private readonly views: IPrimitivePaneView[];

  constructor(zones: FairValueGapZone[] = []) {
    this.zones = zones;

    const resolveTimeToX = (
      targetTime: number,
      mediaWidth: number,
      visibleFrom: number | null,
      visibleTo: number | null,
      isEndBoundary: boolean
    ): number | null => {
      if (!this.chart) return null;
      const timeScale = this.chart.timeScale();
      const direct = timeScale.timeToCoordinate(targetTime as UTCTimestamp);
      if (direct != null) return direct;

      const bars = this.windowCandles;
      if (bars.length > 0) {
        const firstTime = bars[0].time;
        const lastTime = bars[bars.length - 1].time;
        if (targetTime <= firstTime) {
          const firstX = timeScale.timeToCoordinate(firstTime as UTCTimestamp);
          if (firstX != null) return firstX;
          return visibleFrom != null && targetTime <= visibleFrom ? 0 : null;
        }
        if (targetTime > lastTime) {
          return mediaWidth;
        }
        // Cross-timeframe timestamp falls between two active series bars: snap to containing bar.
        let lo = 0;
        let hi = bars.length - 1;
        while (lo < hi) {
          const mid = lo + Math.ceil((hi - lo) / 2);
          if (bars[mid].time <= targetTime) lo = mid;
          else hi = mid - 1;
        }
        const snapped = timeScale.timeToCoordinate(bars[lo].time as UTCTimestamp);
        if (snapped != null) return snapped;
      }

      if (!isEndBoundary && visibleFrom != null && targetTime <= visibleFrom) return 0;
      if (isEndBoundary && visibleTo != null && targetTime >= visibleTo) return mediaWidth;
      return null;
    };

    const projectZones = (mediaSize: { width: number; height: number }): ProjectedRect[] => {
      if (!this.chart || !this.series || !this.zones.length) return [];
      const timeScale = this.chart.timeScale();
      const visibleRange = timeScale.getVisibleRange();
      const visibleFrom =
        visibleRange && typeof visibleRange.from === "number" ? visibleRange.from : null;
      const visibleTo =
        visibleRange && typeof visibleRange.to === "number" ? visibleRange.to : null;

      // Layer order: mitigated background first, then frozen HTF frames, then live LTF boxes,
      // and finally any selected zone last so its highlight border is never covered.
      const selectedId = this.selectedZoneId;
      const nonSelected = this.zones.filter((zone) => zone.id !== selectedId);
      const selected = selectedId
        ? this.zones.filter((zone) => zone.id === selectedId)
        : [];
      const ordered = [
        ...nonSelected.filter((zone) => zone.mitigated && zone.frozen),
        ...nonSelected.filter((zone) => zone.mitigated && !zone.frozen),
        ...nonSelected.filter((zone) => !zone.mitigated && zone.frozen),
        ...nonSelected.filter((zone) => !zone.mitigated && !zone.frozen),
        ...selected,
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

        const bars = this.windowCandles;
        if (
          bars.length > 0 &&
          zone.mitigated &&
          zone.mitigatedTime != null &&
          zone.mitigatedTime < bars[0].time
        ) {
          const firstX = timeScale.timeToCoordinate(bars[0].time as UTCTimestamp);
          if (firstX == null || firstX <= 0) continue;
        }

        const rawLeft = resolveTimeToX(
          zone.startTime,
          mediaSize.width,
          visibleFrom,
          visibleTo,
          false
        );
        if (rawLeft == null) continue;

        let rawRight: number;
        if (zone.mitigated && zone.mitigatedTime != null) {
          const endX = resolveTimeToX(
            zone.mitigatedTime,
            mediaSize.width,
            visibleFrom,
            visibleTo,
            true
          );
          if (endX == null) continue;
          rawRight = endX;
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

    this.projectZonesFn = projectZones;

    const boxesRenderer: IPrimitivePaneRenderer = {
      draw: (target) =>
        target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
          this.lastMediaSize = { width: mediaSize.width, height: mediaSize.height };
          const rects = projectZones(mediaSize);
          if (!rects.length) return;

          for (const rect of rects) {
            const { zone, left, right, width, top, height, ceY } = rect;
            const color = FVG_COLORS[zone.direction];
            const isFrozen = Boolean(zone.frozen);
            const isSelected = zone.id === this.selectedZoneId;

            ctx.save();
            // Fill
            ctx.fillStyle = color;
            const baseFillAlpha = zone.mitigated
              ? isFrozen ? 0.05 : 0.06
              : isFrozen ? 0.10 : 0.15;
            ctx.globalAlpha = isSelected ? Math.min(0.28, baseFillAlpha + 0.08) : baseFillAlpha;
            ctx.fillRect(left, top, width, height);

            // Border
            ctx.strokeStyle = color;
            ctx.globalAlpha = isSelected
              ? 0.98
              : zone.mitigated
                ? isFrozen ? 0.36 : 0.28
                : isFrozen ? 0.78 : 0.55;
            ctx.lineWidth = isSelected ? 2.2 : isFrozen && !zone.mitigated ? 1.6 : 1;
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
              ctx.globalAlpha = isSelected
                ? 1
                : zone.mitigated
                  ? 0.5
                  : isFrozen ? 0.92 : 0.88;
              ctx.lineWidth = isSelected ? 1.5 : isFrozen && !zone.mitigated ? 1.25 : 1;
              ctx.setLineDash(
                zone.mitigated
                  ? [3, 3]
                  : isFrozen
                    ? [8, 4]
                    : [5, 4]
              );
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
          this.lastMediaSize = { width: mediaSize.width, height: mediaSize.height };
          const allRects = projectZones(mediaSize);
          if (!allRects.length) return;

          // Draw selection corner anchors on the top layer so candlesticks never hide them.
          const selectedRect = this.selectedZoneId
            ? allRects.find((rect) => rect.zone.id === this.selectedZoneId)
            : null;
          if (selectedRect) {
            const selColor = FVG_COLORS[selectedRect.zone.direction];
            const anchorLeft = Math.max(3, Math.min(mediaSize.width - 3, selectedRect.left));
            const anchorRight = Math.max(3, Math.min(mediaSize.width - 3, selectedRect.right));
            const anchorTop = Math.max(3, Math.min(mediaSize.height - 3, selectedRect.top));
            const anchorBottom = Math.max(3, Math.min(mediaSize.height - 3, selectedRect.bottom));
            ctx.save();
            ctx.setLineDash([]);
            ctx.fillStyle = "#ffffff";
            ctx.strokeStyle = selColor;
            ctx.lineWidth = 1.6;
            for (const [ax, ay] of [
              [anchorLeft, anchorTop],
              [anchorRight, anchorTop],
              [anchorLeft, anchorBottom],
              [anchorRight, anchorBottom],
            ]) {
              ctx.beginPath();
              ctx.rect(Math.round(ax) - 2.5, Math.round(ay) - 2.5, 5, 5);
              ctx.fill();
              ctx.stroke();
            }
            ctx.restore();
          }

          const rects = allRects.filter(
            (rect) =>
              !rect.zone.mitigated ||
              Boolean(rect.zone.frozen) ||
              rect.zone.id === this.selectedZoneId
          );
          if (!rects.length) return;

          ctx.save();
          ctx.font = "600 10px sans-serif";
          ctx.textAlign = "left";

          const placedBadges: Array<{ x: number; y: number; w: number }> = [];

          for (const rect of rects) {
            const { zone, left, width, top, height, ceY } = rect;
            const isFrozen = Boolean(zone.frozen);
            const isSelected = zone.id === this.selectedZoneId;
            const tfPrefix = zone.sourceTimeframe ? `${zone.sourceTimeframe} ` : "";
            const minWidth = isSelected ? 32 : isFrozen ? 52 : 40;
            if (width < minWidth) continue;
            if (!isSelected && !(isFrozen && !zone.mitigated) && height < 14) continue;
            const color = FVG_COLORS[zone.direction];
            const arrow = zone.direction === "bullish" ? "↑" : "↓";

            const tag = isFrozen
              ? `❄ ${tfPrefix}FVG ${arrow}`
              : `FVG ${arrow}`;
            const tagWidth = ctx.measureText(tag).width;
            let tagX = Math.min(left + 4, mediaSize.width - tagWidth - 8);
            const rawTagY =
              (isFrozen || isSelected) && height < 16 ? top - 15 : top + 2;
            const tagY = Math.max(2, Math.min(mediaSize.height - 14, rawTagY));

            const collides = placedBadges.some(
              (badge) =>
                Math.abs(badge.y - tagY) < 13 &&
                tagX < badge.x + badge.w + 6 &&
                tagX + tagWidth + 6 > badge.x
            );
            if (collides && left + 76 + tagWidth < left + width) {
              tagX = Math.min(left + 76, mediaSize.width - tagWidth - 8);
            }
            placedBadges.push({ x: tagX, y: tagY, w: tagWidth });

            ctx.globalAlpha = isSelected ? 0.96 : zone.mitigated ? 0.65 : 0.9;
            ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
            ctx.fillRect(tagX - 3, tagY, tagWidth + 6, 13);
            if (isSelected || (isFrozen && !zone.mitigated)) {
              ctx.strokeStyle = isSelected ? "#ffffff" : color;
              ctx.globalAlpha = isSelected ? 0.85 : 0.55;
              ctx.lineWidth = 1;
              ctx.strokeRect(tagX - 3 + 0.5, tagY + 0.5, tagWidth + 5, 12);
            }
            ctx.globalAlpha = isSelected ? 1 : zone.mitigated ? 0.72 : 0.98;
            ctx.fillStyle = color;
            ctx.textBaseline = "top";
            ctx.fillText(tag, tagX, tagY + 1.5);

            if (
              (!zone.mitigated || isSelected) &&
              width >= (isFrozen ? 68 : 56) &&
              height >= 30 &&
              ceY - top >= 16 &&
              ceY <= mediaSize.height - 4
            ) {
              const ceLabel = isFrozen && zone.sourceTimeframe ? `${zone.sourceTimeframe} CE` : "CE";
              const ceWidth = ctx.measureText(ceLabel).width;
              const ceX = Math.min(left + 4, mediaSize.width - ceWidth - 8);
              ctx.globalAlpha = 0.82;
              ctx.fillStyle = "rgba(15, 23, 42, 0.8)";
              ctx.fillRect(ceX - 2, ceY - 11, ceWidth + 4, 11);
              ctx.globalAlpha = 0.95;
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
    this.lastMediaSize = null;
    repaint?.();
  }

  paneViews() {
    return this.views;
  }

  setZones(zones: FairValueGapZone[], windowCandles?: readonly TimedBar[]) {
    this.zones = zones;
    if (windowCandles !== undefined) {
      this.windowCandles = windowCandles;
    }
    this.requestUpdate?.();
  }

  setSelectedZoneId(zoneId: string | null) {
    if (this.selectedZoneId === zoneId) return;
    this.selectedZoneId = zoneId;
    this.requestUpdate?.();
  }

  /**
   * Returns the most specific FVG rectangle under `(x, y)` in CSS pane coordinates.
   * Prefers smaller pixel area so inner LTF FVGs remain selectable inside larger frozen HTF FVGs.
   * Named `findZoneAtPoint` so it never collides with Lightweight Charts' built-in `ISeriesPrimitiveBase.hitTest`.
   */
  findZoneAtPoint(
    x: number,
    y: number,
    fallbackSize?: { width: number; height: number }
  ): FairValueGapZone | null {
    if (!this.chart || !this.series || !this.zones.length) return null;
    const mediaSize = this.lastMediaSize ?? fallbackSize ?? {
      width: Math.max(1, this.chart.timeScale().width()),
      height: 2000,
    };
    const rects = this.projectZonesFn(mediaSize);
    if (!rects.length) return null;

    let best: { rect: ProjectedRect; area: number; order: number } | null = null;
    for (let index = 0; index < rects.length; index += 1) {
      const rect = rects[index];
      const hitTop = rect.top - HIT_VERTICAL_PADDING_PX;
      const hitBottom = rect.bottom + HIT_VERTICAL_PADDING_PX;
      if (x < rect.left || x > rect.right || y < hitTop || y > hitBottom) {
        continue;
      }
      const area = Math.max(1, rect.width) * Math.max(8, rect.height);
      if (
        !best ||
        area < best.area - 1 ||
        (Math.abs(area - best.area) <= 1 && index > best.order)
      ) {
        best = { rect, area, order: index };
      }
    }
    return best ? best.rect.zone : null;
  }
}
