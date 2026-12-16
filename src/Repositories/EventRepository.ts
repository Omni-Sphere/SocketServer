import { CalendarEvent, EventDaySchedule } from '../Types/CalendarEvent';
import Database from '../Utilities/Database';
import { EventQueries } from './Queries/EventQueries';

const DEFAULT_START_TIME = '09:00';
const DEFAULT_END_TIME = '18:00';

function normalizeTime(value?: string | null, fallback = DEFAULT_START_TIME): string {
  if (!value) return fallback;
  const trimmed = String(value).trim();
  const match = trimmed.match(/^(\d{2}:\d{2})/);
  return match ? match[1] : fallback;
}

function enumerateDateRange(startDate: string, endDate: string): string[] {
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) {
    throw new Error('Formato de fecha inválido (se esperaba YYYY-MM-DD)');
  }

  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  if (startMs > endMs) {
    throw new Error('La fecha de inicio no puede ser posterior a la fecha de fin');
  }

  const dates: string[] = [];
  const oneDayMs = 24 * 60 * 60 * 1000;
  for (let current = startMs; current <= endMs; current += oneDayMs) {
    const dt = new Date(current);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
  }
  return dates;
}

function validateDaySchedules(days: EventDaySchedule[]): void {
  for (const day of days) {
    if (!/^\d{2}:\d{2}$/.test(day.EventStartTime) || !/^\d{2}:\d{2}$/.test(day.EventEndTime)) {
      throw new Error(`Formato de hora inválido para el día ${day.EventDate}`);
    }
    if (day.EventStartTime >= day.EventEndTime) {
      throw new Error(`La hora de inicio debe ser menor que la hora de fin (${day.EventDate})`);
    }
  }
}

export default class EventRepository {
  private mapRowToEvent(r: any, daysByEvent: Map<number, EventDaySchedule[]>): CalendarEvent {
    const startTime = normalizeTime(r.EventStartTime, DEFAULT_START_TIME);
    const endTime = normalizeTime(r.EventEndTime, DEFAULT_END_TIME);
    const existingDays = daysByEvent.get(r.EventEntry);
    const fallbackDays =
      existingDays && existingDays.length > 0
        ? existingDays
        : enumerateDateRange(r.EventStartDate, r.EventEndDate).map(EventDate => ({
            EventDate,
            EventStartTime: startTime,
            EventEndTime: endTime
          }));

    return {
      EventEntry: r.EventEntry,
      EventStartDate: r.EventStartDate,
      EventEndDate: r.EventEndDate,
      EventStartTime: startTime,
      EventEndTime: endTime,
      EventDays: fallbackDays,
      EventType: {
        Code: String(r.EventTypeCode ?? r.EventType ?? '').trim(),
        Name: String(r.EventTypeName ?? '').trim()
      },
      Consultant: {
        ConsultantEntry: r.ConsultantEntry,
        ConsultantName: r.ConsultantName
      }
    };
  }

  private async insertEventDays(eventEntry: number, days: EventDaySchedule[]): Promise<void> {
    const insertDayQuery = EventQueries.getInsertEventDay();
    for (const day of days) {
      await Database.executePreparedNonQuery(insertDayQuery, {
        EventEntry: eventEntry,
        EventDate: day.EventDate,
        EventStartTime: day.EventStartTime,
        EventEndTime: day.EventEndTime
      });
    }
  }

  public async getAll(): Promise<CalendarEvent[]> {
    const [result, dayRows] = await Promise.all([
      Database.executeQuery<any>(EventQueries.getAll()),
      Database.executeQuery<any>(EventQueries.getAllEventDays())
    ]);

    const daysByEvent = new Map<number, EventDaySchedule[]>();
    for (const row of dayRows) {
      const list = daysByEvent.get(row.EventEntry) || [];
      list.push({
        EventDate: row.EventDate,
        EventStartTime: normalizeTime(row.EventStartTime, DEFAULT_START_TIME),
        EventEndTime: normalizeTime(row.EventEndTime, DEFAULT_END_TIME)
      });
      daysByEvent.set(row.EventEntry, list);
    }

    return result.map(r => this.mapRowToEvent(r, daysByEvent));
  }

  public async getById(id: number): Promise<CalendarEvent | null> {
    const [result, dayRows] = await Promise.all([
      Database.executePreparedQuery<any>(EventQueries.getById(), { EventEntry: id }),
      Database.executePreparedQuery<any>(EventQueries.getEventDaysByEventId(), { EventEntry: id })
    ]);

    if (result.length === 0) return null;

    const daysByEvent = new Map<number, EventDaySchedule[]>();
    daysByEvent.set(
      id,
      dayRows.map(row => ({
        EventDate: row.EventDate,
        EventStartTime: normalizeTime(row.EventStartTime, DEFAULT_START_TIME),
        EventEndTime: normalizeTime(row.EventEndTime, DEFAULT_END_TIME)
      }))
    );

    return this.mapRowToEvent(result[0], daysByEvent);
  }

  public async create(event: CalendarEvent): Promise<CalendarEvent> {
    console.log('Entra repositorio para crear', event);
    const startTime = normalizeTime(event.EventStartTime, DEFAULT_START_TIME);
    const endTime = normalizeTime(event.EventEndTime, DEFAULT_END_TIME);

    // Multi-day creation always uses the same start and end time across all days
    const dates = enumerateDateRange(event.EventStartDate, event.EventEndDate);
    const days: EventDaySchedule[] = dates.map(EventDate => ({
      EventDate,
      EventStartTime: startTime,
      EventEndTime: endTime
    }));
    validateDaySchedules(days);

    const provider = EventQueries.getProvider();
    const baseParams = {
      EventStartDate: event.EventStartDate,
      EventEndDate: event.EventEndDate,
      EventStartTime: startTime,
      EventEndTime: endTime,
      Consultant: event.Consultant.ConsultantEntry,
      EventType: event.EventType.Code.trim()
    };

    let createdEntry: number;
    if (provider === 'mysql') {
      const nextRows = await Database.executeQuery<any>(EventQueries.getNextEventEntryMysql());
      createdEntry = Number(nextRows[0]?.NextEntry ?? 1);
      await Database.executePreparedNonQuery(EventQueries.getCreate(), {
        EventEntry: createdEntry,
        ...baseParams
      });
    } else {
      const insertedRows = await Database.executePreparedQuery<any>(EventQueries.getCreate(), baseParams);
      createdEntry = Number(insertedRows[0]?.EventEntry ?? insertedRows[0]?.evententry);
    }

    await this.insertEventDays(createdEntry, days);

    return {
      ...event,
      EventEntry: createdEntry,
      EventStartTime: startTime,
      EventEndTime: endTime,
      EventDays: days
    };
  }

  public async update(event: CalendarEvent): Promise<CalendarEvent> {
    if (event.EventEntry == null) {
      throw new Error('EventEntry es requerido para actualizar el evento');
    }

    const baseStartTime = normalizeTime(event.EventStartTime, DEFAULT_START_TIME);
    const baseEndTime = normalizeTime(event.EventEndTime, DEFAULT_END_TIME);
    const dates = enumerateDateRange(event.EventStartDate, event.EventEndDate);

    const incomingDayMap = new Map<string, EventDaySchedule>();
    for (const day of event.EventDays || []) {
      incomingDayMap.set(day.EventDate, {
        EventDate: day.EventDate,
        EventStartTime: normalizeTime(day.EventStartTime, baseStartTime),
        EventEndTime: normalizeTime(day.EventEndTime, baseEndTime)
      });
    }

    const days: EventDaySchedule[] = dates.map(date => {
      const custom = incomingDayMap.get(date);
      return (
        custom || {
          EventDate: date,
          EventStartTime: baseStartTime,
          EventEndTime: baseEndTime
        }
      );
    });
    validateDaySchedules(days);

    const headerStartTime = days[0]?.EventStartTime ?? baseStartTime;
    const headerEndTime = days[0]?.EventEndTime ?? baseEndTime;

    await Database.executePreparedNonQuery(EventQueries.getUpdate(), {
      EventEntry: event.EventEntry,
      EventStartDate: event.EventStartDate,
      EventEndDate: event.EventEndDate,
      EventStartTime: headerStartTime,
      EventEndTime: headerEndTime,
      Consultant: event.Consultant.ConsultantEntry,
      EventType: event.EventType.Code.trim()
    });

    await Database.executePreparedNonQuery(EventQueries.getDeleteEventDays(), {
      EventEntry: event.EventEntry
    });
    await this.insertEventDays(event.EventEntry, days);

    return {
      ...event,
      EventStartTime: headerStartTime,
      EventEndTime: headerEndTime,
      EventDays: days
    };
  }

  public async delete(event: CalendarEvent): Promise<void> {
    console.log('Delete Service', event);

    if (event.EventEntry != null) {
      await Database.executePreparedNonQuery(EventQueries.getDeleteEventDays(), {
        EventEntry: event.EventEntry
      });
      await Database.executePreparedNonQuery(EventQueries.getDeleteById(), {
        EventEntry: event.EventEntry
      });
      return;
    }

    await Database.executePreparedNonQuery(EventQueries.getDelete(), {
      ConsultantEntry: event.Consultant.ConsultantEntry,
      EventStartDate: event.EventStartDate,
      EventEndDate: event.EventEndDate,
      EventType: event.EventType.Code.trim()
    });
  }
}
