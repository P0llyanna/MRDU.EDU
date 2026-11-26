export interface RollNumberConfig {
  deptCode: string;
  startingRollNo: string | number;
  endingRollNo: string | number;
  leDeptCode?: string | null;
  leStartingRollNo?: string | number | null;
  leEndingRollNo?: string | number | null;
}

export function isTransferRollNumber(
  roll: number | string | null | undefined,
  transferDeptCode?: string | null
): boolean {
  if (roll === null || roll === undefined) return false;
  const str = String(roll).trim().toUpperCase();

  if (transferDeptCode && transferDeptCode.trim() !== '') {
    if (str.startsWith(transferDeptCode.trim().toUpperCase())) return true;
  }

  if (/^T\d+$/i.test(str) || /^TE\d+$/i.test(str)) return true;
  if (/[A-Z0-9]*T0*\d+$/i.test(str) && !str.includes('R') && !str.includes('L')) return true;

  return false;
}

export function isLateralRollNumber(
  roll: number | string | null | undefined,
  leDeptCode?: string | null
): boolean {
  if (roll === null || roll === undefined) return false;
  const str = String(roll).trim().toUpperCase();

  if (leDeptCode && leDeptCode.trim() !== '') {
    if (str.startsWith(leDeptCode.trim().toUpperCase())) return true;
  }

  if (/^L\d+$/i.test(str) || /^LE\d+$/i.test(str)) return true;
  if (/[A-Z0-9]*L0*\d+$/i.test(str) && !str.includes('R')) return true;

  const num = Number(roll);
  if (!isNaN(num) && num >= 100000) return true;

  return false;
}

export function getGridRollNumber(
  roll: number | string | null | undefined,
  entryTypeOrIsLateral?: 'regular' | 'lateral' | 'transfer' | boolean | string | null,
  leDeptCode?: string | null
): string {
  if (roll === null || roll === undefined) return '';

  if (typeof roll === 'number' && roll >= 100000) {
    return `L${String(roll - 100000).padStart(3, '0')}`;
  }

  const str = String(roll).trim();
  if (!str) return '';

  const match = str.match(/\d+$/);
  const digits = match ? match[0] : '';
  const last3 = digits.length >= 3 ? digits.slice(-3) : digits.padStart(3, '0');

  if (
    entryTypeOrIsLateral === 'transfer' ||
    (typeof entryTypeOrIsLateral === 'string' && entryTypeOrIsLateral.toLowerCase() === 'transfer') ||
    isTransferRollNumber(str)
  ) {
    return `T${last3}`;
  }

  const isLE =
    entryTypeOrIsLateral === 'lateral' ||
    (typeof entryTypeOrIsLateral === 'string' && entryTypeOrIsLateral.toLowerCase() === 'lateral') ||
    entryTypeOrIsLateral === true ||
    isLateralRollNumber(str, leDeptCode);

  if (isLE) {
    return `L${last3}`;
  }

  return last3;
}

export function formatRollNumber(raw: number | string | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'number' && raw >= 100000) {
    return `LE${raw - 100000}`;
  }
  return String(raw).trim();
}

export function parseRollNumberToDb(roll: number | string): string {
  if (typeof roll === 'number') {
    if (roll >= 100000) {
      return `LE${roll - 100000}`;
    }
    return String(roll);
  }
  return roll.trim();
}

export function generateRollNumbersList(config: RollNumberConfig): string[] {
  const result: string[] = [];
  const { deptCode, startingRollNo, endingRollNo, leDeptCode, leStartingRollNo, leEndingRollNo } =
    config;

  const cleanDeptCode = (deptCode || '').trim().toUpperCase();
  const startStr = String(startingRollNo ?? '').trim();
  const endStr = String(endingRollNo ?? '').trim();

  if (cleanDeptCode && startStr !== '' && endStr !== '') {
    const startNum = parseInt(startStr, 10);
    const endNum = parseInt(endStr, 10);
    if (!isNaN(startNum) && !isNaN(endNum) && startNum <= endNum) {
      const padding = Math.max(3, startStr.length, endStr.length);
      for (let i = startNum; i <= endNum; i++) {
        result.push(`${cleanDeptCode}${String(i).padStart(padding, '0')}`);
      }
    }
  }

  const cleanLeDeptCode = (leDeptCode || '').trim().toUpperCase();
  const leStartStr = String(leStartingRollNo ?? '').trim();
  const leEndStr = String(leEndingRollNo ?? '').trim();

  if (cleanLeDeptCode && leStartStr !== '' && leEndStr !== '') {
    const leStartNum = parseInt(leStartStr, 10);
    const leEndNum = parseInt(leEndStr, 10);
    if (!isNaN(leStartNum) && !isNaN(leEndNum) && leStartNum <= leEndNum) {
      const lePadding = Math.max(3, leStartStr.length, leEndStr.length);
      for (let i = leStartNum; i <= leEndNum; i++) {
        const roll = `${cleanLeDeptCode}${String(i).padStart(lePadding, '0')}`;
        if (!result.includes(roll)) {
          result.push(roll);
        }
      }
    }
  }

  return result;
}

export function matchesRollNumberSearch(
  canonicalRoll: string | number,
  query: string,
  entryType?: string | null,
  leDeptCode?: string | null
): boolean {
  if (!query || !query.trim()) return true;
  const q = query.trim().toUpperCase();
  const canonical = String(canonicalRoll).trim().toUpperCase();
  const grid = getGridRollNumber(canonicalRoll, entryType, leDeptCode).toUpperCase();

  if (canonical.includes(q) || grid.includes(q)) return true;
  const numericMatch = canonical.match(/\d+$/);
  if (numericMatch && numericMatch[0].includes(q)) return true;

  return false;
}

export function getEntryTypeRank(
  entryType?: string | null,
  rollNumber?: string | number | null
): number {
  const normType = entryType ? entryType.toLowerCase().trim() : '';
  if (normType === 'regular') return 0;
  if (normType === 'lateral') return 1;
  if (normType === 'transfer') return 2;

  if (rollNumber != null) {
    if (isTransferRollNumber(rollNumber)) return 2;
    if (isLateralRollNumber(rollNumber)) return 1;
  }

  return 0;
}

export function compareRollNumbersNatural(a: string | number, b: string | number): number {
  return String(a).trim().localeCompare(String(b).trim(), undefined, {
    numeric: true,
    sensitivity: 'base',
  });
}

export function sortStudentsByRollNumberGridOrder<
  T extends { rollNumber: string | number; entryType?: string | null },
>(students: T[]): T[] {
  return [...students].sort((a, b) => {
    const rankA = getEntryTypeRank(a.entryType, a.rollNumber);
    const rankB = getEntryTypeRank(b.entryType, b.rollNumber);
    if (rankA !== rankB) return rankA - rankB;
    return compareRollNumbersNatural(a.rollNumber, b.rollNumber);
  });
}

export function sortRollNumbersByGridOrder(rolls: (string | number)[]): (string | number)[] {
  return [...rolls].sort((a, b) => {
    const rankA = getEntryTypeRank(undefined, a);
    const rankB = getEntryTypeRank(undefined, b);
    if (rankA !== rankB) return rankA - rankB;
    return compareRollNumbersNatural(a, b);
  });
}
