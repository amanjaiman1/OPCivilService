/*
 * The web's Tooltip (components/ui/tooltip.tsx): a short line on what a
 * control does. A browser shows it when a mouse rests on the control or a
 * keyboard focuses it, and screen readers hear it as the control's
 * description (`aria-describedby`). A phone has no resting pointer and
 * seldom a keyboard, so the web never shows it there, and nothing must
 * depend on reading it. Here it is the control's accessibility hint, read
 * after its name, as the description is on the web.
 */
import { cloneElement, isValidElement, type ReactElement } from "react";

export function Tooltip({
  content,
  children,
  describe = true,
  srText,
}: {
  content: string;
  /** One control: a Pressable, a button or a link. */
  children: ReactElement<{ accessibilityHint?: string }>;
  /** Off when the line only repeats the control's name, as on the web. */
  describe?: boolean;
  /** What screen readers hear instead of `content`, as on the web. */
  srText?: string;
}) {
  if (!isValidElement(children) || !describe) return children;
  const own = children.props.accessibilityHint;
  const hint = [own, srText ?? content].filter(Boolean).join(". ");
  return cloneElement(children, { accessibilityHint: hint });
}
