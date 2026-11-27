export const APP_NAME = 'Campusly Family';

/** 'mock' answers every API call from src/mock (static demo data). 'http' will call the real server. */
export const API_MODE: 'mock' | 'http' = 'mock';
export const API_BASE_URL = 'https://api.campusly.example/v1';

/** Fake network delay of the mock backend, so loading states are visible. */
export const MOCK_DELAY_MS = 400;

export const MOBILE_LENGTH = 10;
export const OTP_LENGTH = 6;
