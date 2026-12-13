import { describe, expect, it } from "vitest";
import {
  detectScheduleConflict,
  type ScheduleSlotLike,
} from "@/lib/schedule/conflicts";

const baseSlot: ScheduleSlotLike = {
  id: "slot-1",
  classId: "class-a",
  teacherId: "teacher-1",
  dayOfWeek: 0, // Sunday
  startTime: "08:00",
  endTime: "09:30",
  room: "Room 101",
};

describe("detectScheduleConflict", () => {
  it.each([5, 6, -1, 7, 1.5])(
    "rejects invalid dayOfWeek %s with INVALID_DAY",
    (dayOfWeek) => {
      const result = detectScheduleConflict([], {
        ...baseSlot,
        id: undefined,
        dayOfWeek,
      });
      expect(result.ok).toBe(false);
      expect(result.reason).toBe("INVALID_DAY");
    }
  );

  it.each<[string, string, string]>([
    ["8:00", "09:30", "single-digit hour"],
    ["24:00", "24:30", "hour >= 24"],
    ["08:60", "09:30", "minute >= 60"],
    ["invalid", "09:30", "non-numeric time"],
    ["09:30", "09:30", "startTime equals endTime"],
    ["10:00", "09:30", "startTime after endTime"],
  ])(
    "rejects invalid time range (%s - %s: %s) with INVALID_TIME_RANGE",
    (startTime, endTime) => {
      const result = detectScheduleConflict([], {
        ...baseSlot,
        id: undefined,
        startTime,
        endTime,
      });
      expect(result.ok).toBe(false);
      expect(result.reason).toBe("INVALID_TIME_RANGE");
    }
  );

  it("allows valid Sun-Thu slots and back-to-back slots without overlap", () => {
    const existing: ScheduleSlotLike[] = [
      { ...baseSlot, dayOfWeek: 0, startTime: "08:00", endTime: "09:30" },
      { ...baseSlot, id: "slot-thursday", dayOfWeek: 4, startTime: "08:00", endTime: "09:30" },
    ];

    // Immediately after 08:00-09:30 on same class, teacher, room, day
    expect(
      detectScheduleConflict(existing, {
        classId: "class-a",
        teacherId: "teacher-1",
        dayOfWeek: 0,
        startTime: "09:30",
        endTime: "11:00",
        room: "Room 101",
      })
    ).toEqual({ ok: true });

    // Immediately before 08:00-09:30 on same class, teacher, room, day
    expect(
      detectScheduleConflict(existing, {
        classId: "class-a",
        teacherId: "teacher-1",
        dayOfWeek: 0,
        startTime: "07:00",
        endTime: "08:00",
        room: "Room 101",
      })
    ).toEqual({ ok: true });

    // Same time on a different Algerian weekday (Tuesday = 2)
    expect(
      detectScheduleConflict(existing, {
        classId: "class-a",
        teacherId: "teacher-1",
        dayOfWeek: 2,
        startTime: "08:00",
        endTime: "09:30",
        room: "Room 101",
      })
    ).toEqual({ ok: true });
  });

  it("detects TEACHER_CONFLICT on overlapping Sun-Thu slots", () => {
    const result = detectScheduleConflict([baseSlot], {
      classId: "class-b",
      teacherId: "teacher-1",
      dayOfWeek: 0,
      startTime: "09:00",
      endTime: "10:30",
      room: "Room 202",
    });

    expect(result).toEqual({
      ok: false,
      reason: "TEACHER_CONFLICT",
      conflictingSlotId: "slot-1",
    });
  });

  it("detects ROOM_CONFLICT with case-insensitive and trimmed room names", () => {
    const result = detectScheduleConflict([baseSlot], {
      classId: "class-b",
      teacherId: "teacher-2",
      dayOfWeek: 0,
      startTime: "08:30",
      endTime: "09:15",
      room: "  room 101 ",
    });

    expect(result).toEqual({
      ok: false,
      reason: "ROOM_CONFLICT",
      conflictingSlotId: "slot-1",
    });
  });

  it("detects CLASS_CONFLICT when the same class has overlapping slots", () => {
    const result = detectScheduleConflict([baseSlot], {
      classId: "class-a",
      teacherId: "teacher-2",
      dayOfWeek: 0,
      startTime: "07:30",
      endTime: "08:15",
      room: "Lab 1",
    });

    expect(result).toEqual({
      ok: false,
      reason: "CLASS_CONFLICT",
      conflictingSlotId: "slot-1",
    });
  });

  it("ignores slot.id === candidate.id when updating an existing slot", () => {
    const existing: ScheduleSlotLike[] = [
      baseSlot,
      {
        id: "slot-2",
        classId: "class-b",
        teacherId: "teacher-2",
        dayOfWeek: 0,
        startTime: "10:00",
        endTime: "11:30",
        room: "Room 102",
      },
    ];

    // Updating slot-1 to shift slightly in place does not conflict with itself
    const selfUpdate = detectScheduleConflict(existing, {
      ...baseSlot,
      startTime: "08:15",
      endTime: "09:45",
    });
    expect(selfUpdate).toEqual({ ok: true });

    // Updating slot-1 into slot-2's room still conflicts with slot-2
    const conflictWithOther = detectScheduleConflict(existing, {
      ...baseSlot,
      startTime: "10:30",
      endTime: "11:30",
      room: "ROOM 102",
    });
    expect(conflictWithOther).toEqual({
      ok: false,
      reason: "ROOM_CONFLICT",
      conflictingSlotId: "slot-2",
    });
  });
});
