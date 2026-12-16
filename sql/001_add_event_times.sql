-- ============================================================================
-- Migration: 001_add_event_times.sql
-- Description: Adds EventStartTime and EventEndTime to CalendarEvents and
--              creates CalendarEventDays to support per-day time overrides
--              on multi-day events.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. SQL Server (MSSQL) - Primary provider (SoluoneCalendar)
-- ----------------------------------------------------------------------------
IF COL_LENGTH('dbo.CalendarEvents', 'EventStartTime') IS NULL
BEGIN
    ALTER TABLE dbo.CalendarEvents
    ADD EventStartTime TIME(0) NOT NULL
        CONSTRAINT DF_CalendarEvents_EventStartTime DEFAULT '09:00:00';
END;

IF COL_LENGTH('dbo.CalendarEvents', 'EventEndTime') IS NULL
BEGIN
    ALTER TABLE dbo.CalendarEvents
    ADD EventEndTime TIME(0) NOT NULL
        CONSTRAINT DF_CalendarEvents_EventEndTime DEFAULT '18:00:00';
END;

IF OBJECT_ID('dbo.CalendarEventDays', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.CalendarEventDays (
        EventEntry INT NOT NULL,
        EventDate DATE NOT NULL,
        EventStartTime TIME(0) NOT NULL,
        EventEndTime TIME(0) NOT NULL,
        CONSTRAINT PK_CalendarEventDays PRIMARY KEY (EventEntry, EventDate),
        CONSTRAINT FK_CalendarEventDays_CalendarEvents
            FOREIGN KEY (EventEntry)
            REFERENCES dbo.CalendarEvents (EventEntry)
            ON DELETE CASCADE
    );
END;

-- Backfill CalendarEventDays for any existing CalendarEvents rows missing daily entries
;WITH EventDateRange AS (
    SELECT
        e.EventEntry,
        e.EventStartDate AS EventDate,
        e.EventEndDate,
        e.EventStartTime,
        e.EventEndTime
    FROM dbo.CalendarEvents e
    WHERE e.EventStartDate <= e.EventEndDate

    UNION ALL

    SELECT
        r.EventEntry,
        DATEADD(DAY, 1, r.EventDate),
        r.EventEndDate,
        r.EventStartTime,
        r.EventEndTime
    FROM EventDateRange r
    WHERE r.EventDate < r.EventEndDate
)
INSERT INTO dbo.CalendarEventDays (EventEntry, EventDate, EventStartTime, EventEndTime)
SELECT
    r.EventEntry,
    r.EventDate,
    r.EventStartTime,
    r.EventEndTime
FROM EventDateRange r
WHERE NOT EXISTS (
    SELECT 1
    FROM dbo.CalendarEventDays d
    WHERE d.EventEntry = r.EventEntry
      AND d.EventDate = r.EventDate
)
OPTION (MAXRECURSION 0);

-- ----------------------------------------------------------------------------
-- 2. MySQL (Reference DDL when DB_PROVIDER=mysql)
-- ----------------------------------------------------------------------------
/*
ALTER TABLE CalendarEvents
    ADD COLUMN EventStartTime TIME NOT NULL DEFAULT '09:00:00',
    ADD COLUMN EventEndTime TIME NOT NULL DEFAULT '18:00:00';

CREATE TABLE IF NOT EXISTS CalendarEventDays (
    EventEntry INT NOT NULL,
    EventDate DATE NOT NULL,
    EventStartTime TIME NOT NULL,
    EventEndTime TIME NOT NULL,
    PRIMARY KEY (EventEntry, EventDate),
    CONSTRAINT FK_CalendarEventDays_CalendarEvents
        FOREIGN KEY (EventEntry)
        REFERENCES CalendarEvents (EventEntry)
        ON DELETE CASCADE
);
*/

-- ----------------------------------------------------------------------------
-- 3. PostgreSQL (Reference DDL when DB_PROVIDER=postgres)
-- ----------------------------------------------------------------------------
/*
ALTER TABLE CalendarEvents
    ADD COLUMN IF NOT EXISTS EventStartTime TIME NOT NULL DEFAULT '09:00:00',
    ADD COLUMN IF NOT EXISTS EventEndTime TIME NOT NULL DEFAULT '18:00:00';

CREATE TABLE IF NOT EXISTS CalendarEventDays (
    EventEntry INT NOT NULL,
    EventDate DATE NOT NULL,
    EventStartTime TIME NOT NULL,
    EventEndTime TIME NOT NULL,
    PRIMARY KEY (EventEntry, EventDate),
    CONSTRAINT FK_CalendarEventDays_CalendarEvents
        FOREIGN KEY (EventEntry)
        REFERENCES CalendarEvents (EventEntry)
        ON DELETE CASCADE
);
*/
