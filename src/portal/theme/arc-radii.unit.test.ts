import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import postcss from 'postcss'
import { expect, it } from 'vitest'

const SRC = fileURLToPath(new URL('../../', import.meta.url))
const ARC = join(SRC, 'components/arc')
const TOWER_CODE = ['portal', 'components/space', 'components/calendar', 'components/comments']

const sources = (dir: string) =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path))
    .map((path) => readFileSync(join(dir, path), 'utf8'))

const partsIn = (code: string) =>
  [...code.matchAll(/(?:@\/components\/arc\/|\.\.\/)([a-z-]+)\/\1'/g)].map((m) => m[1]!)

const arcPartsTowerRenders = () => {
  const parts = new Set(TOWER_CODE.flatMap((dir) => sources(join(SRC, dir))).flatMap(partsIn))
  for (const part of parts) {
    const dir = join(ARC, part)
    if (existsSync(dir))
      for (const code of sources(dir)) for (const p of partsIn(code)) parts.add(p)
  }
  return [...parts].filter((part) => existsSync(join(ARC, part, `${part}.module.css`)))
}

const pxLiteral = (value: string) => !/var\(|inherit/.test(value) && /\d*\.?\d+px/.test(value)

it('every corner of an Arc part the tower renders reads a radius token', () => {
  const parts = arcPartsTowerRenders()
  expect(parts).toEqual(
    expect.arrayContaining(['dialog', 'drawer', 'bottom-sheet', 'rich-text-editor']),
  )
  const found = parts.flatMap((part) => {
    const css = readFileSync(join(ARC, part, `${part}.module.css`), 'utf8')
    const hits: string[] = []
    postcss.parse(css).walkDecls(/^border(-[a-z]+)*-radius$/, (decl) => {
      if (pxLiteral(decl.value)) hits.push(`${part}: ${decl.prop}: ${decl.value}`)
    })
    return hits
  })
  expect(found).toEqual([])
})
