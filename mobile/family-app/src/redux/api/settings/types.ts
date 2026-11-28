export type AppLanguage = 'en' | 'gu';

export interface NotificationPrefs {
  fees: boolean;
  homework: boolean;
  circulars: boolean;
  attendance: boolean;
  bus: boolean;
  chat: boolean;
}

export interface Settings {
  language: AppLanguage;
  prefs: NotificationPrefs;
}

export type UpdateSettingsBody = Partial<{ language: AppLanguage; prefs: Partial<NotificationPrefs> }>;
