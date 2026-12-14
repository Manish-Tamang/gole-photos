import { FORMAT_VERSION } from '#/lib/protocol'
import { utf8 } from './encoding'

const prefix = `encript/v${FORMAT_VERSION}`

export const aad = {
  vault: () => utf8(`${prefix}/vault`),
  key: (itemId: string) => utf8(`${prefix}/key/${itemId}`),
  meta: (itemId: string) => utf8(`${prefix}/meta/${itemId}`),
  thumb: (itemId: string) => utf8(`${prefix}/thumb/${itemId}`),
  flags: (itemId: string) => utf8(`${prefix}/flags/${itemId}`),
  chunk: (itemId: string, index: number, count: number) => utf8(`${prefix}/chunk/${itemId}/${index}/${count}`),
}

export const hkdfInfo = {
  kek: utf8(`${prefix}/kek`),
  auth: utf8(`${prefix}/auth`),
}
