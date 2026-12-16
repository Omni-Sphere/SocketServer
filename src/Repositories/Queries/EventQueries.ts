import 'dotenv/config';

export class EventQueries {
    public static getProvider(): string {
        return (process.env.DB_PROVIDER || 'mssql').toLowerCase();
    }

    public static getAll(): string {
        const provider = this.getProvider();
        if (provider === 'mysql') {
            return `
                SELECT 
                    e.EventEntry,
                    DATE_FORMAT(e.EventStartDate, '%Y-%m-%d') AS EventStartDate,
                    DATE_FORMAT(e.EventEndDate, '%Y-%m-%d') AS EventEndDate,
                    TIME_FORMAT(e.EventStartTime, '%H:%i') AS EventStartTime,
                    TIME_FORMAT(e.EventEndTime, '%H:%i') AS EventEndTime,
                    TRIM(COALESCE(et.Code, e.EventType)) AS EventTypeCode,
                    TRIM(COALESCE(et.Name, '')) AS EventTypeName,
                    c.ConsultantEntry,
                    c.ConsultantName
                FROM CalendarEvents e
                INNER JOIN Consultants c ON e.ConsultantEntry = c.ConsultantEntry
                LEFT JOIN EventTypes et ON TRIM(e.EventType) = TRIM(et.Code)
            `;
        } else if (provider === 'postgres' || provider === 'pg' || provider === 'postgresql') {
            return `
                SELECT 
                    e.EventEntry AS "EventEntry",
                    TO_CHAR(e.EventStartDate, 'YYYY-MM-DD') AS "EventStartDate",
                    TO_CHAR(e.EventEndDate, 'YYYY-MM-DD') AS "EventEndDate",
                    TO_CHAR(e.EventStartTime, 'HH24:MI') AS "EventStartTime",
                    TO_CHAR(e.EventEndTime, 'HH24:MI') AS "EventEndTime",
                    TRIM(COALESCE(et.Code, e.EventType)) AS "EventTypeCode",
                    TRIM(COALESCE(et.Name, '')) AS "EventTypeName",
                    c.ConsultantEntry AS "ConsultantEntry",
                    c.ConsultantName AS "ConsultantName"
                FROM CalendarEvents e
                INNER JOIN Consultants c ON e.ConsultantEntry = c.ConsultantEntry
                LEFT JOIN EventTypes et ON TRIM(e.EventType) = TRIM(et.Code)
            `;
        } else {
            // MSSQL
            return `
                SELECT 
                    e.EventEntry,
                    CONVERT(varchar(10), e.EventStartDate, 23) AS EventStartDate,
                    CONVERT(varchar(10), e.EventEndDate, 23) AS EventEndDate,
                    CONVERT(varchar(5), e.EventStartTime, 108) AS EventStartTime,
                    CONVERT(varchar(5), e.EventEndTime, 108) AS EventEndTime,
                    RTRIM(COALESCE(et.Code, e.EventType)) AS EventTypeCode,
                    RTRIM(COALESCE(et.Name, '')) AS EventTypeName,
                    c.ConsultantEntry,
                    c.ConsultantName
                FROM CalendarEvents e
                INNER JOIN Consultants c ON e.ConsultantEntry = c.ConsultantEntry
                LEFT JOIN EventTypes et ON RTRIM(e.EventType) = RTRIM(et.Code)
            `;
        }
    }

    public static getById(): string {
        return this.getAll() + "\n WHERE e.EventEntry = @EventEntry";
    }

    public static getAllEventDays(): string {
        const provider = this.getProvider();
        if (provider === 'mysql') {
            return `
                SELECT
                    EventEntry,
                    DATE_FORMAT(EventDate, '%Y-%m-%d') AS EventDate,
                    TIME_FORMAT(EventStartTime, '%H:%i') AS EventStartTime,
                    TIME_FORMAT(EventEndTime, '%H:%i') AS EventEndTime
                FROM CalendarEventDays
                ORDER BY EventEntry, EventDate
            `;
        } else if (provider === 'postgres' || provider === 'pg' || provider === 'postgresql') {
            return `
                SELECT
                    EventEntry AS "EventEntry",
                    TO_CHAR(EventDate, 'YYYY-MM-DD') AS "EventDate",
                    TO_CHAR(EventStartTime, 'HH24:MI') AS "EventStartTime",
                    TO_CHAR(EventEndTime, 'HH24:MI') AS "EventEndTime"
                FROM CalendarEventDays
                ORDER BY EventEntry, EventDate
            `;
        } else {
            // MSSQL
            return `
                SELECT
                    EventEntry,
                    CONVERT(varchar(10), EventDate, 23) AS EventDate,
                    CONVERT(varchar(5), EventStartTime, 108) AS EventStartTime,
                    CONVERT(varchar(5), EventEndTime, 108) AS EventEndTime
                FROM CalendarEventDays
                ORDER BY EventEntry, EventDate
            `;
        }
    }

    public static getEventDaysByEventId(): string {
        const provider = this.getProvider();
        if (provider === 'mysql') {
            return `
                SELECT
                    EventEntry,
                    DATE_FORMAT(EventDate, '%Y-%m-%d') AS EventDate,
                    TIME_FORMAT(EventStartTime, '%H:%i') AS EventStartTime,
                    TIME_FORMAT(EventEndTime, '%H:%i') AS EventEndTime
                FROM CalendarEventDays
                WHERE EventEntry = @EventEntry
                ORDER BY EventDate
            `;
        } else if (provider === 'postgres' || provider === 'pg' || provider === 'postgresql') {
            return `
                SELECT
                    EventEntry AS "EventEntry",
                    TO_CHAR(EventDate, 'YYYY-MM-DD') AS "EventDate",
                    TO_CHAR(EventStartTime, 'HH24:MI') AS "EventStartTime",
                    TO_CHAR(EventEndTime, 'HH24:MI') AS "EventEndTime"
                FROM CalendarEventDays
                WHERE EventEntry = @EventEntry
                ORDER BY EventDate
            `;
        } else {
            // MSSQL
            return `
                SELECT
                    EventEntry,
                    CONVERT(varchar(10), EventDate, 23) AS EventDate,
                    CONVERT(varchar(5), EventStartTime, 108) AS EventStartTime,
                    CONVERT(varchar(5), EventEndTime, 108) AS EventEndTime
                FROM CalendarEventDays
                WHERE EventEntry = @EventEntry
                ORDER BY EventDate
            `;
        }
    }

    public static getNextEventEntryMysql(): string {
        return `SELECT IFNULL(MAX(ce.EventEntry), 0) + 1 AS NextEntry FROM CalendarEvents ce`;
    }

    public static getCreate(): string {
        const provider = this.getProvider();
        if (provider === 'mysql') {
            return `
                INSERT INTO CalendarEvents (EventEntry, EventStartDate, EventEndDate, EventStartTime, EventEndTime, ConsultantEntry, EventType)
                VALUES (@EventEntry, @EventStartDate, @EventEndDate, @EventStartTime, @EventEndTime, @Consultant, @EventType)
            `;
        } else if (provider === 'postgres' || provider === 'pg' || provider === 'postgresql') {
            return `
                INSERT INTO CalendarEvents (EventEntry, EventStartDate, EventEndDate, EventStartTime, EventEndTime, ConsultantEntry, EventType)
                VALUES (( SELECT COALESCE(MAX(EventEntry), 0) + 1 FROM CalendarEvents ), @EventStartDate, @EventEndDate, @EventStartTime, @EventEndTime, @Consultant, @EventType)
                RETURNING EventEntry AS "EventEntry"
            `;
        } else {
            // MSSQL
            return `
                INSERT INTO CalendarEvents (EventEntry, EventStartDate, EventEndDate, EventStartTime, EventEndTime, ConsultantEntry, EventType)
                OUTPUT INSERTED.EventEntry
                VALUES (( SELECT ISNULL(MAX([EventEntry]), 0) + 1 FROM CalendarEvents ), @EventStartDate, @EventEndDate, @EventStartTime, @EventEndTime, @Consultant, @EventType)
            `;
        }
    }

    public static getInsertEventDay(): string {
        return `
            INSERT INTO CalendarEventDays (EventEntry, EventDate, EventStartTime, EventEndTime)
            VALUES (@EventEntry, @EventDate, @EventStartTime, @EventEndTime)
        `;
    }

    public static getDeleteEventDays(): string {
        return `
            DELETE FROM CalendarEventDays
            WHERE EventEntry = @EventEntry
        `;
    }

    public static getUpdate(): string {
        return `
            UPDATE CalendarEvents
            SET EventStartDate = @EventStartDate,
                EventEndDate = @EventEndDate,
                EventStartTime = @EventStartTime,
                EventEndTime = @EventEndTime,
                ConsultantEntry = @Consultant,
                EventType = @EventType
            WHERE EventEntry = @EventEntry
        `;
    }

    public static getDeleteById(): string {
        return `
            DELETE FROM CalendarEvents
            WHERE EventEntry = @EventEntry
        `;
    }

    public static getDelete(): string {
        return `
            DELETE FROM CalendarEvents 
            WHERE ConsultantEntry = @ConsultantEntry
            AND EventStartDate = @EventStartDate
            AND EventEndDate = @EventEndDate
            AND EventType = @EventType
        `;
    }
}
