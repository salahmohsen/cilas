import { describe, expect, it } from 'vitest'

import { MOVE_SPRING, SIZE_SPRING, STRETCH_SECONDS, stretchAt } from './bar-motion'

describe('the phone bar springs', () => {
  it.each([SIZE_SPRING, MOVE_SPRING])(
    'are critically damped, so they never overshoot',
    (spring) => {
      expect(spring.damping).toBeCloseTo(2 * Math.sqrt(spring.stiffness), 0)
    },
  )
})

describe('the pill stretch', () => {
  it('is 1 by 1 before and after a move', () => {
    expect(stretchAt(0)).toEqual({ x: 1, y: 1 })
    expect(stretchAt(STRETCH_SECONDS)).toEqual({ x: 1, y: 1 })
    expect(stretchAt(STRETCH_SECONDS + 5)).toEqual({ x: 1, y: 1 })
  })

  it("matches Arc's frames: widest near 150ms, dips at 50ms, tallest near 250ms", () => {
    expect(stretchAt(0.15).x).toBeCloseTo(1.22, 2)
    expect(stretchAt(0.05).y).toBeCloseTo(0.95, 2)
    expect(stretchAt(0.25).y).toBeCloseTo(1.078, 3)
  })

  it('moves between two keys in a straight line', () => {
    expect(stretchAt(0.175).x).toBeCloseTo((1.22 + 1.17) / 2, 3)
  })
})
