import type { UnitInputDto } from '@/api/dto/syllabus';
import type { Board, ClassKey } from './school';

/**
 * Board starter lists (Flow 14c brief D5). The product ships NO official board syllabus: these three lists use generic chapter names written
 * by us, are labelled "Starter list. Confirm with a school before launch." and are not named after any textbook. They exist so the "Use a
 * board template" path can be built and tested. Real templates would be supplied by the Platform Admin later, after the permission or legal
 * check of brief question Q3. A template holds no dates and no ids; using one copies it into a Draft.
 */

export interface BoardTemplateDef {
  id: string;
  board: Board;
  classKey: ClassKey;
  /** The subject code of the school's subject list ("MAT"). */
  subjectCode: string;
  stream: string;
  title: string;
  edition: string;
  units: UnitInputDto[];
}

const ch = (name: string, periods: number, topics: string[] = [], outcomes: string[] = []): UnitInputDto['chapters'][number] => ({
  name,
  periods,
  topics: topics.map((t) => ({ name: t })),
  outcomes: outcomes.map((text) => ({ text })),
});
const unit = (name: string, chapters: UnitInputDto['chapters']): UnitInputDto => ({ name, termId: null, chapters });

export const BOARD_TEMPLATES: BoardTemplateDef[] = [
  {
    id: 'tpl_cbse_6_mat',
    board: 'CBSE',
    classKey: '6',
    subjectCode: 'MAT',
    stream: '',
    title: 'Starter list: Mathematics, Class 6',
    edition: '2026-27',
    units: [
      unit('Numbers', [
        ch('Whole numbers', 8, ['Number line', 'Operations', 'Properties'], ['Reads, writes and compares whole numbers', 'Uses the number line for sums and differences']),
        ch('Factors and multiples', 8, ['Factors', 'Multiples', 'Common factors and multiples']),
        ch('Fractions', 10, ['Parts of a whole', 'Equivalent fractions', 'Adding and subtracting fractions'], ['Compares and orders simple fractions']),
        ch('Decimals', 8, ['Tenths and hundredths', 'Adding and subtracting decimals']),
      ]),
      unit('Algebra and geometry', [
        ch('Patterns and simple equations', 8, ['Number patterns', 'Variables', 'Solving a simple equation']),
        ch('Basic shapes', 8, ['Points, lines and rays', 'Triangles and quadrilaterals', 'Circles']),
        ch('Angles and lines', 8, ['Measuring angles', 'Parallel and perpendicular lines']),
        ch('Perimeter and area', 10, ['Perimeter of a figure', 'Area of rectangle and square']),
      ]),
      unit('Data and symmetry', [ch('Data handling', 6, ['Tally marks', 'Pictographs', 'Bar graphs']), ch('Symmetry', 6, ['Lines of symmetry', 'Reflection'])]),
    ],
  },
  {
    id: 'tpl_cbse_7_mat',
    board: 'CBSE',
    classKey: '7',
    subjectCode: 'MAT',
    stream: '',
    title: 'Starter list: Mathematics, Class 7',
    edition: '2026-27',
    units: [
      unit('Numbers', [
        ch('Integers', 8, ['Negative numbers', 'Adding and subtracting integers', 'Multiplying and dividing integers'], ['Uses integers in daily situations']),
        ch('Fractions and decimals', 10, ['Multiplying fractions', 'Dividing fractions', 'Decimals']),
        ch('Rational numbers', 8, ['Positive and negative rationals', 'Comparing rationals']),
        ch('Comparing quantities', 8, ['Ratio', 'Percentage', 'Profit and loss']),
      ]),
      unit('Algebra and geometry', [
        ch('Simple equations', 8, ['Forming equations', 'Solving equations']),
        ch('Lines and angles', 8, ['Pairs of angles', 'Lines cut by a transversal']),
        ch('Triangles', 10, ['Angle sum', 'Congruence', 'Types of triangles']),
        ch('Perimeter and area', 10, ['Parallelogram and triangle', 'Circles']),
      ]),
      unit('Data and symmetry', [ch('Data handling', 6, ['Mean and median', 'Bar graphs']), ch('Symmetry', 5, ['Line symmetry', 'Rotational symmetry'])]),
    ],
  },
  {
    id: 'tpl_cbse_9_sci',
    board: 'CBSE',
    classKey: '9',
    subjectCode: 'SCI',
    stream: '',
    title: 'Starter list: Science, Class 9',
    edition: '2026-27',
    units: [
      unit('Matter', [ch('Matter around us', 10, ['States of matter', 'Change of state']), ch('Atoms and molecules', 10, ['Laws of combination', 'Atomic mass', 'Mole concept'])]),
      unit('The living world', [ch('The cell', 8, ['Cell structure', 'Organelles']), ch('Tissues', 8, ['Plant tissues', 'Animal tissues'])]),
      unit('Motion and energy', [
        ch('Motion', 12, ['Distance and displacement', 'Speed and velocity', 'Equations of motion']),
        ch('Force and laws of motion', 12, ['Three laws of motion', 'Momentum']),
        ch('Gravitation', 8, ['Universal law', 'Free fall']),
        ch('Work and energy', 10, ['Work', 'Kinetic and potential energy']),
        ch('Sound', 8, ['Waves', 'Echo']),
      ]),
    ],
  },
];

export const templateOf = (id: string): BoardTemplateDef | undefined => BOARD_TEMPLATES.find((t) => t.id === id);
