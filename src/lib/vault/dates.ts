const DATE = String.raw`((?:19|20)\d\d)[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])`
const WITH_TIME = new RegExp(String.raw`(?<!\d)${DATE}[-_ T.]?([01]\d|2[0-3])[-_.]?([0-5]\d)[-_.]?([0-5]\d)`)
const DATE_ONLY = new RegExp(String.raw`(?<!\d)${DATE}(?!\d)`)
const MONTH_FIRST = /(?<!\d)(\d\d)_(\d\d)_((?:19|20)\d\d)[ _]([01]\d|2[0-3])_([0-5]\d)_([0-5]\d)/
const EPOCH = /(?<!\d)(1\d{12})(?!\d)/
const EARLIEST = 946_684_800_000

function plausible(time: number): boolean {
  return Number.isFinite(time) && time >= EARLIEST && time <= Date.now() + 86_400_000
}

function at(year: number, month: number, day: number, hour: number, minute: number, second: number): number | null {
  const date = new Date(year, month - 1, day, hour, minute, second)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
  const time = date.getTime()
  return plausible(time) ? time : null
}

function digitRun(name: string, start: number): number {
  let end = start
  while (end < name.length && name[end]! >= '0' && name[end]! <= '9') end++
  return end - start
}

export function dateFromName(name: string): number | null {
  const timed = WITH_TIME.exec(name)
  if (timed && digitRun(name, timed.index) <= 17) {
    const [, y, mo, d, h, mi, s] = timed.map(Number)
    const time = at(y!, mo!, d!, h!, mi!, s!)
    if (time !== null) return time
  }
  const dated = DATE_ONLY.exec(name)
  if (dated) {
    const [, y, mo, d] = dated.map(Number)
    const time = at(y!, mo!, d!, 12, 0, 0)
    if (time !== null) return time
  }
  const flipped = MONTH_FIRST.exec(name)
  if (flipped) {
    const [, a, b, y, h, mi, s] = flipped.map(Number)
    const [month, day] = a! <= 12 ? [a!, b!] : [b!, a!]
    const time = at(y!, month, day, h!, mi!, s!)
    if (time !== null) return time
  }
  const epoch = EPOCH.exec(name)
  if (epoch) {
    const time = Number(epoch[1])
    if (plausible(time)) return time
  }
  return null
}
