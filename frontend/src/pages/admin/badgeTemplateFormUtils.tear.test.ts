import { gen, property } from '@anomaly/tear/pbt';
import { propTest } from '@anomaly/tear/pbt/vitest';
import { expect } from 'vitest';
import {
    A6_HEIGHT_MM,
    A6_WIDTH_MM,
    boxesOverlap,
    computeNudgePosition,
    findOverlappingIndices,
} from './badgeTemplateFormUtils';

const options = { seed: 424242, maxRuns: 300, failureDir: 'none' } as const;

const rectangle = gen
    .record({
        w: gen.int({ min: 5, max: A6_WIDTH_MM }),
        h: gen.int({ min: 3, max: A6_HEIGHT_MM }),
        x: gen.int({ min: 0, max: A6_WIDTH_MM }),
        y: gen.int({ min: 0, max: A6_HEIGHT_MM }),
    })
    .map(({ w, h, x, y }) => ({
        w,
        h,
        x: Math.min(x, A6_WIDTH_MM - w),
        y: Math.min(y, A6_HEIGHT_MM - h),
    }));

type Rectangle = { x: number; y: number; w: number; h: number };

// An intersection must have strictly positive width and height.
function intersects(a: Rectangle, b: Rectangle): boolean {
    const width = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const height = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return width > 0 && height > 0;
}

propTest(
    'nudging a badge box moves only along the chosen axis and stops at the card edge',
    options,
    property(rectangle, gen.constantFrom(1, 5), (box, step) => {
        const { x, y, w, h } = box;
        const cases = [
            ['left', { x: x - Math.min(step, x), y }],
            ['right', { x: x + Math.min(step, A6_WIDTH_MM - w - x), y }],
            ['up', { x, y: y - Math.min(step, y) }],
            ['down', { x, y: y + Math.min(step, A6_HEIGHT_MM - h - y) }],
        ] as const;

        for (const [direction, expected] of cases) {
            const actual = computeNudgePosition(box, direction, step, box);
            expect(actual).toEqual(expected);
            expect(actual.x).toBeGreaterThanOrEqual(0);
            expect(actual.y).toBeGreaterThanOrEqual(0);
            expect(actual.x + w).toBeLessThanOrEqual(A6_WIDTH_MM);
            expect(actual.y + h).toBeLessThanOrEqual(A6_HEIGHT_MM);
        }
    }),
);

propTest(
    'overlap warnings match positive-area intersections and mark both participants',
    options,
    property(gen.array(rectangle, { minLength: 0, maxLength: 8 }), rows => {
        for (const a of rows) {
            for (const b of rows) {
                expect(boxesOverlap(a, b)).toBe(intersects(a, b));
                expect(boxesOverlap(a, b)).toBe(boxesOverlap(b, a));
            }
        }

        const expected = rows.flatMap((row, i) =>
            rows.some((other, j) => i !== j && intersects(row, other)) ? [i] : [],
        );
        expect([...findOverlappingIndices(rows)].sort((a, b) => a - b)).toEqual(expected);
    }),
);

propTest(
    'shared horizontal and vertical badge edges never trigger overlap warnings',
    options,
    property(
        gen.int({ min: 5, max: 40 }),
        gen.int({ min: 3, max: 40 }),
        gen.int({ min: 0, max: 20 }),
        gen.int({ min: 0, max: 20 }),
        (w, h, x, y) => {
            const a = { x, y, w, h };
            const right = { ...a, x: x + w };
            const below = { ...a, y: y + h };
            expect(boxesOverlap(a, right)).toBe(false);
            expect(boxesOverlap(a, below)).toBe(false);
            expect(findOverlappingIndices([a, right, below]).size).toBe(0);
        },
    ),
);
