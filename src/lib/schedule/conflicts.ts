export interface ScheduleSlotLike {
  id?: string;
  classId: string;
  teacherId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room: string;
}

export interface ConflictResult {
  ok: boolean;
  reason?:
    | "INVALID_DAY"
    | "INVALID_TIME_RANGE"
    | "TEACHER_CONFLICT"
    | "ROOM_CONFLICT"
    | "CLASS_CONFLICT";
  conflictingSlotId?: string;
}

const TIME_24H_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function parseTimeToMinutes(time: string): number | null {
  if (typeof time !== "string") return null;
  const match = TIME_24H_RE.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

export function detectScheduleConflict(
  existing: ScheduleSlotLike[],
  candidate: ScheduleSlotLike
): ConflictResult {
  if (
    !Number.isInteger(candidate.dayOfWeek) ||
    candidate.dayOfWeek < 0 ||
    candidate.dayOfWeek > 4
  ) {
    return { ok: false, reason: "INVALID_DAY" };
  }

  const candidateStart = parseTimeToMinutes(candidate.startTime);
  const candidateEnd = parseTimeToMinutes(candidate.endTime);

  if (
    candidateStart === null ||
    candidateEnd === null ||
    candidateStart >= candidateEnd
  ) {
    return { ok: false, reason: "INVALID_TIME_RANGE" };
  }

  const normalizedCandidateRoom = candidate.room.trim().toLowerCase();

  for (const slot of existing) {
    if (candidate.id !== undefined && slot.id === candidate.id) {
      continue;
    }

    if (slot.dayOfWeek !== candidate.dayOfWeek) {
      continue;
    }

    const slotStart = parseTimeToMinutes(slot.startTime);
    const slotEnd = parseTimeToMinutes(slot.endTime);
    if (slotStart === null || slotEnd === null) {
      continue;
    }

    const overlaps = slotStart < candidateEnd && candidateStart < slotEnd;
    if (!overlaps) {
      continue;
    }

    if (slot.teacherId === candidate.teacherId) {
      return {
        ok: false,
        reason: "TEACHER_CONFLICT",
        conflictingSlotId: slot.id,
      };
    }

    if (slot.room.trim().toLowerCase() === normalizedCandidateRoom) {
      return {
        ok: false,
        reason: "ROOM_CONFLICT",
        conflictingSlotId: slot.id,
      };
    }

    if (slot.classId === candidate.classId) {
      return {
        ok: false,
        reason: "CLASS_CONFLICT",
        conflictingSlotId: slot.id,
      };
    }
  }

  return { ok: true };
}
