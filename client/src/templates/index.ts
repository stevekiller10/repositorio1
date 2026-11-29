import type { ComponentType } from 'react';
import type { Template } from '@auditas/shared';
import { ClassifyTask } from './ClassifyTask';
import { HotspotsTask } from './HotspotsTask';
import { MatrixTask } from './MatrixTask';
import { RecognizeTask } from './RecognizeTask';
import { SequenceTask } from './SequenceTask';
import { TableReviewTask } from './TableReviewTask';
import type { TemplateProps } from './types';

/** Registro de plantillas: para añadir una nueva basta con crear el componente y listarlo aquí. */
export const templates: Record<Template, ComponentType<TemplateProps>> = {
  classify: ClassifyTask,
  recognize: RecognizeTask,
  matrix: MatrixTask,
  table_review: TableReviewTask,
  hotspots: HotspotsTask,
  sequence: SequenceTask,
};
