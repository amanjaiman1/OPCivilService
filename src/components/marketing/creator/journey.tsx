import { Check } from "lucide-react";
import { CREATOR_PAGE } from "@/content/creator";
import { cn } from "@/lib/utils";
import styles from "./creator.module.css";

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;

/* Where each loose piece of stage 1 sits: a little off true, as paper does. */
const SCATTER: Vars[] = [
  { "--x": "-2px", "--y": "0px", "--r": "-3deg" },
  { "--x": "4px", "--y": "3px", "--r": "2.5deg" },
  { "--x": "-3px", "--y": "-2px", "--r": "1.5deg" },
  { "--x": "2px", "--y": "4px", "--r": "-2deg" },
  { "--x": "-1px", "--y": "1px", "--r": "3deg" },
];

/**
 * From fragmented preparation to one connected system: three stages in an
 * ordered list, so a screen reader hears them in order with every item.
 * The joins between them are decoration. Drawn in its final state; it
 * moves only when the scroll reveal marks it as arriving.
 */
export function Journey() {
  const { journey, journeyCaption } = CREATOR_PAGE.story;
  const [fragmented, engineering, ecosystem] = journey;
  return (
    <figure className={styles.journey}>
      <figcaption className={styles.journeyCaption}>{journeyCaption}</figcaption>
      <ol className={styles.stages}>
        <li className={styles.stage} data-reveal="">
          <span className={styles.stageNum} aria-hidden>
            01
          </span>
          <h3 className={styles.stageTitle}>{fragmented.title}</h3>
          <ul className={cn(styles.stageList, styles.scatter)}>
            {fragmented.items.map((item, k) => (
              <li key={item} className={styles.scrap} style={{ ...SCATTER[k % SCATTER.length], "--k": k } as Vars}>
                {item}
              </li>
            ))}
          </ul>
        </li>

        <Join />

        <li className={cn(styles.stage, styles.stageEngine)} data-reveal="">
          <span className={styles.stageNum} aria-hidden>
            02
          </span>
          <h3 className={styles.stageTitle}>{engineering.title}</h3>
          <ul className={cn(styles.stageList, styles.engineList)}>
            {engineering.items.map((item, k) => (
              <li key={item} style={{ "--k": k } as Vars}>
                <span className={styles.engineTick} aria-hidden>
                  <Check className="h-3 w-3" strokeWidth={3} />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </li>

        <Join />

        <li className={styles.stage} data-reveal="">
          <span className={styles.stageNum} aria-hidden>
            03
          </span>
          <h3 className={styles.stageTitle}>{ecosystem.title}</h3>
          <ul className={cn(styles.stageList, styles.ecosystem)}>
            {ecosystem.items.map((item, k) => (
              <li key={item} className={styles.module} style={{ "--k": k } as Vars}>
                <span className={styles.moduleDot} aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </li>
      </ol>
    </figure>
  );
}

function Join() {
  return (
    <li className={styles.connector} data-reveal="fade" aria-hidden>
      <span className={styles.connectorLine} />
      <span className={styles.connectorSpark} />
    </li>
  );
}
