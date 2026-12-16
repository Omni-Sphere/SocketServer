export type Consultant = {
  ConsultantEntry: number;
  ConsultantName?: string;
};

export type EventType = {
  Code: string;
  Name: string;
};

export type EventDaySchedule = {
  EventDate: string;
  EventStartTime: string;
  EventEndTime: string;
};

export type CalendarEvent = {
  EventEntry?: number;
  EventStartDate: string;
  EventEndDate: string;
  EventStartTime: string;
  EventEndTime: string;
  EventDays?: EventDaySchedule[];
  Consultant: Consultant;
  EventType: EventType;
};
