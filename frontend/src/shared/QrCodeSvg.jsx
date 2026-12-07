// Pure-JS ISO/IEC 18004 QR Code (Model 2, Error Correction Level M, Versions 1-10)

const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
{
  let x = 1
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x
    GF_LOG[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255]
}

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0
  return GF_EXP[GF_LOG[a] + GF_LOG[b]]
}

function rsGeneratorPoly(ecLen) {
  let poly = [1]
  for (let i = 0; i < ecLen; i++) {
    const next = new Array(poly.length + 1).fill(0)
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j]
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i])
    }
    poly = next
  }
  return poly
}

function rsEncode(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen)
  const res = new Uint8Array(data.length + ecLen)
  res.set(data)
  for (let i = 0; i < data.length; i++) {
    const factor = res[i]
    if (factor !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], factor)
      }
    }
  }
  return res.slice(data.length)
}

// Level M capacity & RS block specs for Versions 1..10:
// [totalCodewords, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data]
const VERSION_SPECS_M = [
  null,
  [26, 10, 1, 16, 0, 0],
  [44, 16, 1, 28, 0, 0],
  [70, 26, 1, 44, 0, 0],
  [100, 18, 2, 32, 0, 0],
  [134, 24, 2, 43, 0, 0],
  [172, 16, 4, 27, 0, 0],
  [196, 18, 4, 31, 0, 0],
  [242, 22, 2, 38, 2, 39],
  [292, 22, 3, 36, 2, 37],
  [346, 26, 4, 43, 1, 44],
]

const ALIGNMENT_CENTERS = [
  null,
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
]

function encodeBytesToCodewords(bytes) {
  let version = 1
  while (version <= 10) {
    const [, , g1b, g1d, g2b, g2d] = VERSION_SPECS_M[version]
    const totalData = g1b * g1d + g2b * g2d
    const countBits = version <= 9 ? 8 : 16
    const neededBits = 4 + countBits + bytes.length * 8
    if (neededBits <= totalData * 8) break
    version++
  }
  if (version > 10) version = 10

  const [, ecLen, g1b, g1d, g2b, g2d] = VERSION_SPECS_M[version]
  const totalData = g1b * g1d + g2b * g2d
  const countBits = version <= 9 ? 8 : 16

  const bits = []
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1)
  }

  pushBits(0b0100, 4) // Byte mode
  pushBits(bytes.length, countBits)
  for (const b of bytes) pushBits(b, 8)

  const maxBits = totalData * 8
  const terminator = Math.min(4, maxBits - bits.length)
  for (let i = 0; i < terminator; i++) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)

  const dataCw = []
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0
    for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j]
    dataCw.push(val)
  }
  const padBytes = [0xec, 0x11]
  let p = 0
  while (dataCw.length < totalData) {
    dataCw.push(padBytes[p % 2])
    p++
  }

  const blocks = []
  const ecBlocks = []
  let offset = 0
  for (let i = 0; i < g1b; i++) {
    const slice = dataCw.slice(offset, offset + g1d)
    blocks.push(slice)
    ecBlocks.push(rsEncode(slice, ecLen))
    offset += g1d
  }
  for (let i = 0; i < g2b; i++) {
    const slice = dataCw.slice(offset, offset + g2d)
    blocks.push(slice)
    ecBlocks.push(rsEncode(slice, ecLen))
    offset += g2d
  }

  const interleaved = []
  const maxDataLen = Math.max(g1d, g2d)
  for (let i = 0; i < maxDataLen; i++) {
    for (const b of blocks) {
      if (i < b.length) interleaved.push(b[i])
    }
  }
  for (let i = 0; i < ecLen; i++) {
    for (const ec of ecBlocks) interleaved.push(ec[i])
  }

  return { version, codewords: interleaved }
}

function buildQrMatrix(text) {
  const bytes = new TextEncoder().encode(String(text || ''))
  const { version, codewords } = encodeBytesToCodewords(bytes)
  const size = version * 4 + 17

  const modules = Array.from({ length: size }, () => new Array(size).fill(false))
  const isFunc = Array.from({ length: size }, () => new Array(size).fill(false))

  const setFunc = (r, c, dark) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      modules[r][c] = dark
      isFunc[r][c] = true
    }
  }

  const drawFinder = (top, left) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = top + r
        const cc = left + c
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6
        const onBorder = r === 0 || r === 6 || c === 0 || c === 6
        const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4
        setFunc(rr, cc, inOuter && (onBorder || inCore))
      }
    }
  }

  drawFinder(0, 0)
  drawFinder(0, size - 7)
  drawFinder(size - 7, 0)

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0)
    setFunc(i, 6, i % 2 === 0)
  }

  // Alignment patterns
  const centers = ALIGNMENT_CENTERS[version]
  for (const rCenter of centers) {
    for (const cCenter of centers) {
      if (
        (rCenter === 6 && cCenter === 6) ||
        (rCenter === 6 && cCenter === size - 7) ||
        (rCenter === size - 7 && cCenter === 6)
      ) {
        continue
      }
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc))
          setFunc(rCenter + dr, cCenter + dc, dist === 2 || dist === 0)
        }
      }
    }
  }

  // Reserve format info areas + dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false)
      setFunc(i, 8, false)
    }
    if (i < 8) {
      setFunc(8, size - 1 - i, false)
      setFunc(size - 1 - i, 8, false)
    }
  }
  setFunc(4 * version + 9, 8, true)

  // Version info for >= 7
  if (version >= 7) {
    let rem = version
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25)
    const vBits = (version << 12) | rem
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >> i) & 1) === 1
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      setFunc(a, b, bit)
      setFunc(b, a, bit)
    }
  }

  // Place data bits in zig-zag
  const allBits = []
  for (const cw of codewords) {
    for (let i = 7; i >= 0; i--) allBits.push(((cw >> i) & 1) === 1)
  }

  let bitIdx = 0
  let up = true
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert++) {
      const r = up ? size - 1 - vert : vert
      for (let lr = 0; lr < 2; lr++) {
        const c = right - lr
        if (!isFunc[r][c]) {
          modules[r][c] = bitIdx < allBits.length ? allBits[bitIdx] : false
          bitIdx++
        }
      }
    }
    up = !up
  }

  const maskFn = (mask, r, c) => {
    switch (mask) {
      case 0: return (r + c) % 2 === 0
      case 1: return r % 2 === 0
      case 2: return c % 3 === 0
      case 3: return (r + c) % 3 === 0
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0
      default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
    }
  }

  const writeFormat = (grid, mask) => {
    // Error correction M = 00
    const data = (0b00 << 3) | mask
    let rem = data
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537)
    const fmt = ((data << 10) | rem) ^ 0x5412
    for (let i = 0; i <= 5; i++) grid[8][i] = ((fmt >> i) & 1) === 1
    grid[8][7] = ((fmt >> 6) & 1) === 1
    grid[8][8] = ((fmt >> 7) & 1) === 1
    grid[7][8] = ((fmt >> 8) & 1) === 1
    for (let i = 9; i < 15; i++) grid[14 - i][8] = ((fmt >> i) & 1) === 1
    for (let i = 0; i < 8; i++) grid[size - 1 - i][8] = ((fmt >> i) & 1) === 1
    for (let i = 8; i < 15; i++) grid[8][size - 15 + i] = ((fmt >> i) & 1) === 1
  }

  const scoreGrid = (grid) => {
    let penalty = 0
    for (let r = 0; r < size; r++) {
      let run = 1
      for (let c = 1; c < size; c++) {
        if (grid[r][c] === grid[r][c - 1]) run++
        else {
          if (run >= 5) penalty += 3 + (run - 5)
          run = 1
        }
      }
      if (run >= 5) penalty += 3 + (run - 5)
    }
    for (let c = 0; c < size; c++) {
      let run = 1
      for (let r = 1; r < size; r++) {
        if (grid[r][c] === grid[r - 1][c]) run++
        else {
          if (run >= 5) penalty += 3 + (run - 5)
          run = 1
        }
      }
      if (run >= 5) penalty += 3 + (run - 5)
    }
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = grid[r][c]
        if (grid[r][c + 1] === v && grid[r + 1][c] === v && grid[r + 1][c + 1] === v) penalty += 3
      }
    }
    let dark = 0
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) if (grid[r][c]) dark++
    }
    const pct = (dark * 100) / (size * size)
    penalty += Math.floor(Math.abs(pct - 50) / 5) * 10
    return penalty
  }

  let bestGrid = null
  let bestScore = Infinity
  for (let mask = 0; mask < 8; mask++) {
    const candidate = modules.map((row, r) =>
      row.map((val, c) => (isFunc[r][c] ? val : val !== maskFn(mask, r, c))),
    )
    writeFormat(candidate, mask)
    const sc = scoreGrid(candidate)
    if (sc < bestScore) {
      bestScore = sc
      bestGrid = candidate
    }
  }

  return bestGrid
}

export default function QrCodeSvg({ value, size = 196 }) {
  const matrix = buildQrMatrix(value)
  const quiet = 4
  const dim = matrix.length + quiet * 2

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${dim} ${dim}`}
      role="img"
      aria-label="Invite QR Code"
      shapeRendering="crispEdges"
    >
      <rect width={dim} height={dim} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((dark, c) =>
          dark ? <rect key={`${r}-${c}`} x={c + quiet} y={r + quiet} width={1} height={1} fill="#17262b" /> : null,
        ),
      )}
    </svg>
  )
}
