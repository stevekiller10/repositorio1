import type { ControlDef, PublicEvidence, TaskInstancePublic } from '@auditas/shared';

/** Contrato de una plantilla de minijuego: muestra la evidencia actual y avisa la respuesta. */
export interface TemplateProps {
  instance: TaskInstancePublic;
  evidence: PublicEvidence;
  /** Número de evidencia (empezando en 1), para el rótulo "EVIDENCIA n". */
  position: number;
  controls: ControlDef[];
  locked: boolean;
  onAnswer: (given: string) => void;
}
