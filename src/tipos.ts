// Dados de visitas e feedbacks: o site grava, as funções do Netlify somam e o painel mostra.
export interface Conexao { type: string; downlink: number | null; rtt: number | null }

export interface Visita {
  id: string;
  visitorId: string;
  timestamp: string;
  sessionCount: number;
  firstVisitDate: string;
  isReturning: boolean;
  referrer: string;
  device: string;
  browser: string;
  browserVersion: string;
  os: string;
  screenWidth: number;
  screenHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  devicePixelRatio: number;
  language: string;
  languages: string[];
  timezone: string;
  cookiesEnabled: boolean;
  doNotTrack: boolean;
  touchScreen: boolean;
  hardwareConcurrency: number | null;
  deviceMemory: number | null;
  connection: Conexao;
  utmParams: Record<string, string> | null;
  page: string;
  fullUrl: string;
  colorDepth: number;
  platform: string;
}

export interface Feedback {
  id: string;
  visitorId: string;
  timestamp: string;
  rating: number;
  foundWhatNeeded: boolean;
  message: string;
  contact: string;
  device: string;
  browser: string;
  sessionCount: number;
}

export interface Secao { id: string; visitorId: string; section: string; timestamp: string }

export interface Metricas<V = Visita, F = Feedback> {
  totalVisits: number;
  visitsToday: number;
  uniqueVisitors: number;
  returningVisitors: number;
  totalFeedbacks: number;
  avgRating: number;
  foundPercent: number;
  visitsByDay: { date: string; count: number }[];
  deviceStats: Record<string, number>;
  browserStats: Record<string, number>;
  osStats: Record<string, number>;
  sectionStats: Record<string, number>;
  recentVisits: V[];
  recentFeedbacks: F[];
}
