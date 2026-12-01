"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import type { EntryGuide } from "@/lib/entry-guides";
import { GuideExample } from "./guide-example";

/**
 * How to record something on this page: three steps through the real form,
 * then an example entry and what saving it does elsewhere. Nothing here is
 * written anywhere; the example is text on screen.
 */
export default function EntryGuideDialog({ guide, onClose, onTour }: {
  guide: EntryGuide;
  onClose: () => void;
  onTour?: () => void;
}) {
  const [step, setStep] = useState(0);
  const reduceMotion = useReducedMotion();
  const last = guide.steps.length;
  return (
    <Modal open onClose={onClose} title={guide.title} description="How to fill it in, an example, and what saving does. Nothing here changes your records."
      footer={
        <>
          {onTour && <Button variant="ghost" size="sm" className="mr-auto" onClick={onTour}>Full tour</Button>}
          {step > 0 && <Button variant="ghost" size="sm" onClick={() => setStep(step - 1)}><ChevronLeft className="h-4 w-4" /> Back</Button>}
          {step < last ? <Button size="sm" onClick={() => setStep(step + 1)}>Next <ChevronRight className="h-4 w-4" /></Button>
            : <Button size="sm" onClick={onClose}>Done</Button>}
        </>
      }
    >
      <div className="min-h-32 space-y-3">
        <p className="text-xs font-semibold text-paper/65">{step < last ? `Step ${step + 1} of ${last}` : "An example, and what saving does"}</p>
        <AnimatePresence initial={false}>
          <motion.div key={step} initial={{ opacity: 0, y: reduceMotion ? 0 : 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.16 }} aria-live="polite">
            {step < last ? <p className="text-sm leading-relaxed text-paper">{guide.steps[step]}</p> : <GuideExample guide={guide} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </Modal>
  );
}
