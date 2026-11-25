const BASIC_PROFILES = new Set([66, 77, 88]);
const EXTENDED_PROFILES = new Set([44, 83, 86, 100, 110, 118, 122, 128, 134, 135, 138, 139, 244]);
const LEVELS = new Set([9, 10, 11, 12, 13, 20, 21, 22, 30, 31, 32, 40, 41, 42, 50, 51, 52, 60, 61, 62]);
const MAX_FRAME_MACROBLOCKS = 139_264;

function levelCapability(profile: number, compatibility: number, level: number): number {
  const isLevel1b = level === 9 || (level === 11 && BASIC_PROFILES.has(profile) && (compatibility & 0x10) !== 0);
  return isLevel1b ? 10.5 : level;
}

function requireAvc(condition: boolean): asserts condition {
  if (!condition) throw new Error("Invalid AVC configuration.");
}

class ParameterBits {
  private readonly bytes: Uint8Array;
  private readonly end: number;
  private position = 0;

  constructor(nal: Buffer) {
    const bytes = new Uint8Array(nal.length - 1);
    let length = 0;
    let zeros = 0;
    for (let index = 1; index < nal.length; index++) {
      const byte = nal[index];
      if (zeros === 2) {
        requireAvc(byte >= 3);
        if (byte === 3) {
          requireAvc(index + 1 < nal.length && nal[index + 1] <= 3);
          zeros = 0;
          continue;
        }
      }
      bytes[length++] = byte;
      zeros = byte === 0 ? zeros + 1 : 0;
    }

    // The final one bit is rbsp_stop_one_bit. Keep it out of syntax element reads.
    const last = bytes[length - 1];
    requireAvc(length > 0 && last !== 0);
    let padding = 1;
    while ((last & (1 << (padding - 1))) === 0) padding++;
    this.bytes = bytes;
    this.end = length * 8 - padding;
  }

  get done(): boolean {
    return this.position === this.end;
  }

  read(width: number): number {
    requireAvc(this.position + width <= this.end);
    let value = 0;
    const end = this.position + width;
    for (; this.position < end; this.position++) {
      const bit = (this.bytes[this.position >>> 3] >>> (7 - (this.position & 7))) & 1;
      value = value * 2 + bit;
    }
    return value;
  }

  flag(): boolean {
    return this.read(1) === 1;
  }

  unsigned(maximum = 0xffff_fffe): number {
    let zeros = 0;
    while (!this.flag()) {
      zeros++;
      requireAvc(zeros <= 31);
    }
    const value = 2 ** zeros - 1 + this.read(zeros);
    requireAvc(value <= maximum);
    return value;
  }

  signed(minimum = -0x7fff_ffff, maximum = 0x7fff_ffff): number {
    const code = this.unsigned();
    const value = code % 2 ? (code + 1) / 2 : -code / 2;
    requireAvc(value >= minimum && value <= maximum);
    return value;
  }
}

function readScalingLists(bits: ParameterBits, count: number): void {
  for (let list = 0; list < count; list++) {
    if (!bits.flag()) continue;
    let scale = 8;
    const size = list < 6 ? 16 : 64;
    for (let i = 0; i < size && scale !== 0; i++) {
      scale = (scale + bits.signed(-128, 127) + 256) % 256;
    }
  }
}

function readBufferingParameters(bits: ParameterBits): void {
  const buffers = bits.unsigned(31) + 1;
  bits.read(8); // Bit rate and buffer size scales.
  for (let index = 0; index < buffers; index++) {
    bits.unsigned();
    bits.unsigned();
    bits.flag();
  }
  bits.read(20); // Delay and time offset lengths.
}

function readVideoUsability(bits: ParameterBits): void {
  if (bits.flag() && bits.read(8) === 255) bits.read(32); // Extended sample aspect ratio.
  if (bits.flag()) bits.flag(); // Overscan.
  if (bits.flag()) {
    bits.read(4); // Video format and full-range flag.
    if (bits.flag()) bits.read(24); // Colour description.
  }
  if (bits.flag()) {
    bits.unsigned(5);
    bits.unsigned(5);
  }
  if (bits.flag()) {
    const unitsPerTick = bits.read(32);
    const timeScale = bits.read(32);
    requireAvc(unitsPerTick > 0 && timeScale > 0);
    bits.flag();
  }
  const nalBuffering = bits.flag();
  if (nalBuffering) readBufferingParameters(bits);
  const videoBuffering = bits.flag();
  if (videoBuffering) readBufferingParameters(bits);
  if (nalBuffering || videoBuffering) bits.flag(); // Low-delay mode.
  bits.flag(); // Picture structure present.
  if (bits.flag()) {
    bits.flag(); // Motion vectors over picture boundaries.
    for (let item = 0; item < 6; item++) bits.unsigned(16);
  }
}

function readSequenceParameters(nal: Buffer) {
  const bits = new ParameterBits(nal);
  const profile = bits.read(8);
  const compatibility = bits.read(8);
  const level = bits.read(8);
  const extended = EXTENDED_PROFILES.has(profile);
  requireAvc((extended || BASIC_PROFILES.has(profile)) && (compatibility & 3) === 0 && LEVELS.has(level));

  const id = bits.unsigned(31);
  let chromaFormat = 1;
  let lumaDepthMinus8 = 0;
  let chromaDepthMinus8 = 0;
  let separatePlanes = false;
  if (extended) {
    chromaFormat = bits.unsigned(3);
    separatePlanes = chromaFormat === 3 && bits.flag();
    lumaDepthMinus8 = bits.unsigned(6);
    chromaDepthMinus8 = bits.unsigned(6);
    bits.flag(); // Transform bypass.
    if (bits.flag()) readScalingLists(bits, chromaFormat === 3 ? 12 : 8);
  }

  bits.unsigned(12); // log2_max_frame_num_minus4
  const pictureOrder = bits.unsigned(2);
  if (pictureOrder === 0) bits.unsigned(12);
  if (pictureOrder === 1) {
    bits.flag();
    bits.signed();
    bits.signed();
    const offsets = bits.unsigned(255);
    for (let index = 0; index < offsets; index++) bits.signed();
  }
  bits.unsigned(16); // Reference frames.
  bits.flag(); // Frame number gaps allowed.
  const widthInMacroblocks = bits.unsigned(MAX_FRAME_MACROBLOCKS - 1) + 1;
  const heightInMapUnits = bits.unsigned(MAX_FRAME_MACROBLOCKS - 1) + 1;
  const frameOnly = bits.flag();
  if (!frameOnly) bits.flag(); // Macroblock adaptive frame/field mode.
  bits.flag(); // Direct 8x8 inference.

  const mapUnits = widthInMacroblocks * heightInMapUnits;
  const frameHeightMultiplier = frameOnly ? 1 : 2;
  requireAvc(mapUnits * frameHeightMultiplier <= MAX_FRAME_MACROBLOCKS);
  if (bits.flag()) {
    const cropWidth = bits.unsigned() + bits.unsigned();
    const cropHeight = bits.unsigned() + bits.unsigned();
    const chromaArray = separatePlanes ? 0 : chromaFormat;
    const cropUnitWidth = chromaArray === 1 || chromaArray === 2 ? 2 : 1;
    const cropUnitHeight = chromaArray === 1 ? 2 : 1;
    requireAvc(cropWidth * cropUnitWidth < widthInMacroblocks * 16 &&
      cropHeight * cropUnitHeight < heightInMapUnits * 16);
  }
  if (bits.flag()) readVideoUsability(bits);
  requireAvc(bits.done);
  return {
    id, level: levelCapability(profile, compatibility, level), compatibility,
    chromaFormat, lumaDepthMinus8, chromaDepthMinus8, mapUnits,
  };
}

function readSliceGroups(bits: ParameterBits, mapUnits: number): void {
  const groups = bits.unsigned(7) + 1;
  if (groups === 1) return;
  switch (bits.unsigned(6)) {
    case 0:
      for (let group = 0; group < groups; group++) bits.unsigned(mapUnits - 1);
      break;
    case 1:
      break;
    case 2:
      for (let group = 1; group < groups; group++) {
        const topLeft = bits.unsigned(mapUnits - 1);
        requireAvc(bits.unsigned(mapUnits - 1) >= topLeft);
      }
      break;
    case 3:
    case 4:
    case 5:
      bits.flag();
      bits.unsigned(mapUnits - 1);
      break;
    case 6: {
      requireAvc(bits.unsigned(mapUnits - 1) === mapUnits - 1);
      const width = Math.ceil(Math.log2(groups));
      for (let unit = 0; unit < mapUnits; unit++) requireAvc(bits.read(width) < groups);
      break;
    }
  }
}

type SequenceParameters = ReturnType<typeof readSequenceParameters>;

function readPictureParameters(nal: Buffer, sequences: ReadonlyMap<number, SequenceParameters>): void {
  const bits = new ParameterBits(nal);
  bits.unsigned(255); // Picture parameter set ID.
  const sequence = sequences.get(bits.unsigned(31));
  requireAvc(sequence !== undefined);
  bits.read(2); // Entropy coding and bottom field order flags.
  readSliceGroups(bits, sequence.mapUnits);
  bits.unsigned(31); // Default active reference indices for lists 0 and 1.
  bits.unsigned(31);
  bits.flag();
  requireAvc(bits.read(2) <= 2); // Weighted prediction mode.
  bits.signed(-26 - 6 * sequence.lumaDepthMinus8, 25);
  bits.signed(-26, 25);
  bits.signed(-12, 12);
  bits.read(3); // Deblocking, constrained intra prediction and redundant picture flags.
  if (!bits.done) {
    const transform8x8 = bits.flag();
    if (bits.flag()) {
      const count = transform8x8 ? (sequence.chromaFormat === 3 ? 12 : 8) : 6;
      readScalingLists(bits, count);
    }
    bits.signed(-12, 12); // Second chroma quantizer offset.
  }
  requireAvc(bits.done);
}

// H.264 §§ 7.3.2 and Annex E. MP4 sample decoding remains the player's responsibility.
export function readAvcLengthSize(configuration: Buffer): number {
  const [version, profile, compatibility, level, lengthByte, sequenceCountByte] = configuration;
  const extended = EXTENDED_PROFILES.has(profile);
  requireAvc(configuration.length >= 7 && version === 1 && (extended || BASIC_PROFILES.has(profile)) &&
    (compatibility & 3) === 0 && LEVELS.has(level) && (lengthByte & 0xfc) === 0xfc &&
    (sequenceCountByte & 0xe0) === 0xe0);
  const lengthSize = (lengthByte & 3) + 1;
  const sequenceCount = sequenceCountByte & 31;
  requireAvc(lengthSize !== 3 && sequenceCount > 0);

  let offset = 6;
  function nextParameterSet(kind: number): Buffer {
    requireAvc(offset + 2 <= configuration.length);
    const size = configuration.readUInt16BE(offset);
    offset += 2;
    const end = offset + size;
    requireAvc(size >= 2 && end <= configuration.length);
    const nal = configuration.subarray(offset, end);
    requireAvc((nal[0] & 0x9f) === kind && (nal[0] & 0x60) !== 0);
    offset = end;
    return nal;
  }

  const sequences = new Map<number, SequenceParameters>();
  const maximumLevel = levelCapability(profile, compatibility, level);
  for (let index = 0; index < sequenceCount; index++) {
    const sequence = readSequenceParameters(nextParameterSet(7));
    requireAvc(sequence.level <= maximumLevel && (compatibility & sequence.compatibility) === compatibility);
    sequences.set(sequence.id, sequence);
  }
  const pictureCount = configuration[offset++];
  requireAvc(pictureCount > 0);
  for (let index = 0; index < pictureCount; index++) readPictureParameters(nextParameterSet(8), sequences);

  // Some encoders omit the High-profile extension when no SPS extension is needed.
  if (offset < configuration.length) {
    requireAvc(extended && offset + 4 <= configuration.length);
    const chroma = configuration[offset++];
    const lumaDepth = configuration[offset++];
    const chromaDepth = configuration[offset++];
    const extensionCount = configuration[offset++];
    requireAvc((chroma & 0xfc) === 0xfc && (lumaDepth & 0xf8) === 0xf8 && (chromaDepth & 0xf8) === 0xf8);
    for (const sequence of sequences.values()) {
      requireAvc((chroma & 3) === sequence.chromaFormat && (lumaDepth & 7) === sequence.lumaDepthMinus8 &&
        (chromaDepth & 7) === sequence.chromaDepthMinus8);
    }
    for (let index = 0; index < extensionCount; index++) {
      const bits = new ParameterBits(nextParameterSet(13));
      requireAvc(sequences.has(bits.unsigned(31)));
      if (bits.unsigned(3) !== 0) {
        const alphaDepth = bits.unsigned(4) + 9;
        bits.flag();
        bits.read(alphaDepth * 2);
      }
      requireAvc(!bits.flag() && bits.done);
    }
  }
  requireAvc(offset === configuration.length);
  return lengthSize;
}
