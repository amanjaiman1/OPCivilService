import { getImageProps } from "next/image";
import { SHOTS } from "@/components/marketing/shots";
import { cn } from "@/lib/utils";
import { TAKEN_AT, type Region } from "./visuals";
import styles from "./home.module.css";

/**
 * One part of a genuine screenshot, shown at a size that can be read: the
 * whole picture is placed so that the region fills the box's width, from
 * its top. The box is at least the region's proportions and may be taller,
 * showing more of the same screen below. Lazy, like everything below the
 * opening.
 */
export function Crop({ region, sizes, className }: { region: Region; sizes: string; className?: string }) {
  const shot = SHOTS[region.shot];
  const cssWidth = shot.width / TAKEN_AT;
  const { props } = getImageProps({ src: shot.src, alt: region.alt, width: shot.width, height: shot.height, sizes, quality: 80 });
  return (
    <div className={cn(styles.crop, className)} style={{ aspectRatio: `${region.w} / ${region.h}` }}>
      {/* A crop of next/image's own picture (getImageProps); the alt describes the part shown. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        {...props}
        alt={props.alt}
        loading="lazy"
        decoding="async"
        className={styles.cropImg}
        style={{
          // In the box's own width (container units), so a taller box shows more of the screen below.
          width: `calc(100cqw * ${(cssWidth / region.w).toFixed(4)})`,
          left: `calc(-100cqw * ${(region.x / region.w).toFixed(4)})`,
          top: `calc(-100cqw * ${(region.y / region.w).toFixed(4)})`,
        }}
      />
    </div>
  );
}
