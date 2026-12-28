import { describe, expect, it } from 'vitest'
import { contrast, formatColor, isDark, over, parseColor, readable, type Rgba } from './color'

const rgb = (hex: string) => parseColor(hex)!

describe('colours', () => {
  it('reads the ways theme files write them, and nothing else', () => {
    expect(parseColor('#1f1f1f')).toEqual([31, 31, 31, 1])
    expect(parseColor(' #FFF ')).toEqual([255, 255, 255, 1])
    expect(parseColor('#f008')).toEqual([255, 0, 0, 136 / 255])
    expect(parseColor('#00000080')).toEqual([0, 0, 0, 128 / 255])
    expect(parseColor('rgb(1, 2, 3)')).toEqual([1, 2, 3, 1])
    expect(parseColor('rgba(24, 24, 24, .94)')).toEqual([24, 24, 24, 0.94])
    const others = ['#12345', '#1234567', 'red', 'rgb(1,2)', 'rgb(1,2,300)', 'rgba(0,0,0,2)', '', 7]
    for (const other of others) expect(parseColor(other)).toBeNull()
  })

  it('writes them back', () => {
    for (const color of ['rgb(1, 2, 3)', 'rgba(24, 24, 24, 0.94)']) {
      expect(formatColor(rgb(color))).toBe(color)
    }
  })

  it('measures contrast as WCAG does', () => {
    expect(contrast(rgb('#000'), rgb('#fff'))).toBeCloseTo(21, 5)
    expect(contrast(rgb('#777'), rgb('#fff'))).toBeCloseTo(4.48, 2)
    expect(contrast(rgb('#fff'), rgb('#777'))).toBeCloseTo(4.48, 2)
    expect(isDark(rgb('#002b36'))).toBe(true)
    expect(isDark(rgb('#d8d8d8'))).toBe(false)
  })

  it('lays a see-through colour on another', () => {
    expect(over([255, 255, 255, 0.2], rgb('#000'))).toEqual([51, 51, 51, 1])
  })

  it('changes a colour only if it is too faint, and no more than it needs', () => {
    const black: Rgba = [0, 0, 0, 1]
    const page = [rgb('#fdf6e3')]
    expect(readable(rgb('#202122'), page, 4.5, black)).toEqual(rgb('#202122'))
    const darker = readable(rgb('#93a1a1'), page, 4.5, black)
    expect(contrast(darker, page[0])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(darker, page[0])).toBeLessThan(5.2)
  })

  it('refuses a colour padded out to fill the device’s storage', () => {
    expect(parseColor(`rgb(${'0'.repeat(1000)}16, 16, 16)`)).toBeNull()
  })
})
