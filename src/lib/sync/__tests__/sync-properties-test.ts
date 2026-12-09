// Property-based tests for the CRDT pieces the sync engine relies on: devices
// only converge if merge is commutative, associative and idempotent, and if
// clocks never go backwards.
import * as fc from 'fast-check';

import { HybridLogicalClock, mergePayloads, type RecordPayload } from '..';
import type { Json } from '../types';

const stamp = (wall: number, counter: number, node: string) =>
  `${wall.toString(36).padStart(11, '0')}:${counter.toString(36).padStart(5, '0')}:${node}`;

const arbStamp = fc
  .tuple(fc.integer({ min: 0, max: 50 }), fc.integer({ min: 0, max: 3 }), fc.constantFrom('a', 'b', 'c'))
  .map(([wall, counter, node]) => stamp(wall, counter, node));

// Values as they arrive after a JSON round trip (so no -0 or undefined).
const arbValue = fc.jsonValue({ maxDepth: 2 }).map((v) => JSON.parse(JSON.stringify(v)) as Json);

// Every field carries a value and the clock of the write that set it.
const arbPayload: fc.Arbitrary<RecordPayload> = fc
  .tuple(
    fc.constantFrom('person', 'note'),
    fc.dictionary(fc.constantFrom('name', 'nickname', 'tag', 'date'), fc.tuple(arbValue, arbStamp)),
  )
  .map(([kind, entries]) => ({
    kind,
    fields: Object.fromEntries(Object.entries(entries).map(([k, [value]]) => [k, value])),
    clocks: Object.fromEntries(Object.entries(entries).map(([k, [, clock]]) => [k, clock])),
  }));

describe('mergePayloads properties', () => {
  it('is commutative', () => {
    fc.assert(
      fc.property(arbPayload, arbPayload, (a, b) => {
        // eslint-disable-next-line sonarjs/arguments-order -- swapping the arguments is the point
        expect(mergePayloads(a, b)).toEqual(mergePayloads(b, a));
      }),
    );
  });

  it('is associative', () => {
    fc.assert(
      fc.property(arbPayload, arbPayload, arbPayload, (a, b, c) => {
        expect(mergePayloads(mergePayloads(a, b), c)).toEqual(mergePayloads(a, mergePayloads(b, c)));
      }),
    );
  });

  it('is idempotent', () => {
    fc.assert(
      fc.property(arbPayload, arbPayload, (a, b) => {
        expect(mergePayloads(a, a)).toEqual(a);
        const merged = mergePayloads(a, b);
        expect(mergePayloads(merged, b)).toEqual(merged);
      }),
    );
  });

  it('keeps, for every field, the value with the newest clock', () => {
    fc.assert(
      fc.property(arbPayload, arbPayload, (a, b) => {
        const merged = mergePayloads(a, b);
        for (const [key, clock] of Object.entries(merged.clocks)) {
          expect(clock >= (a.clocks[key] ?? '')).toBe(true);
          expect(clock >= (b.clocks[key] ?? '')).toBe(true);
        }
      }),
    );
  });
});

type ClockOp = { type: 'tick'; now: number } | { type: 'receive'; now: number; stamp: string };

const arbOps = fc.array(
  fc.oneof(
    fc.record({ type: fc.constant('tick' as const), now: fc.integer({ min: 0, max: 100 }) }),
    fc.record({
      type: fc.constant('receive' as const),
      now: fc.integer({ min: 0, max: 100 }),
      stamp: fc
        .tuple(fc.integer({ min: 0, max: 120 }), fc.integer({ min: 0, max: 20 }))
        .map(([wall, counter]) => stamp(wall, counter, 'remote')),
    }),
  ),
  { maxLength: 60 },
);

describe('HybridLogicalClock properties', () => {
  it('issues strictly increasing stamps that follow everything it has seen, even if the wall clock jumps back', () => {
    fc.assert(
      fc.property(arbOps, (ops: ClockOp[]) => {
        let wall = 0;
        const clock = new HybridLogicalClock('local', () => wall);
        let latest = '';
        const outOfOrder: string[] = [];
        for (const op of ops) {
          wall = op.now;
          if (op.type === 'receive') {
            clock.receive(op.stamp);
            latest = op.stamp > latest ? op.stamp : latest;
          } else {
            const next = clock.tick();
            if (next <= latest) outOfOrder.push(`${next} after ${latest}`);
            latest = next;
          }
        }
        expect(outOfOrder).toEqual([]);
      }),
    );
  });
});
